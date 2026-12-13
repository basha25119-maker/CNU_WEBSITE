"""
Core booking business logic:
- booking reference generation
- availability calculation (specific barber, or "no preference" aggregated
  across every qualified barber at the branch)
- the transactional, race-safe appointment-creation flow, including
  auto-assignment of a barber when the customer has no preference

This is the most important file in the project: it is what guarantees
two customers can never double-book the same barber for an overlapping
time slot, even under concurrent requests — whether or not a specific
barber was requested.
"""
import secrets
import string
from datetime import date, datetime, time, timedelta
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status

from app.booking_services import MAX_SERVICES, save_services
from app.config import settings
from app.database import execute, fetch_all, fetch_one, get_connection

ACTIVE_STATUSES = ("BOOKED", "CONFIRMED")

# (day_of_week 0=Sunday, opens, closes)
SHOP_HOURS = [(0, "10:00", "20:00")] + [(day, "10:00", "21:00") for day in range(1, 7)]

# All working hours, time-off, and appointment times in the database are
# naive wall-clock times in the shop's own timezone (no UTC conversion
# anywhere in storage or in the availability calculation). Browsers,
# however, very commonly send timezone-aware ISO strings — e.g. JavaScript's
# `Date.toISOString()` always produces a "...Z" (UTC) suffix. If that
# reaches the backend un-normalized, comparing it against a naive
# `datetime.now()` raises `TypeError: can't compare offset-naive and
# offset-aware datetimes`, which previously surfaced to the customer as a
# generic 500 error on booking — the exact "many issues selecting the
# date" symptom. Every incoming datetime is normalized here before use.
SHOP_TIMEZONE = ZoneInfo("Europe/London")


def normalize_to_shop_local(value: datetime) -> datetime:
    """
    If `value` carries timezone info, convert it to the shop's local time
    and drop the timezone (so it compares cleanly against the naive
    working-hours/appointment data). If it's already naive, it's assumed
    to already represent shop-local wall-clock time and is returned as-is.
    """
    if value.tzinfo is not None:
        return value.astimezone(SHOP_TIMEZONE).replace(tzinfo=None)
    return value


def _as_time(value) -> time:
    """
    PyMySQL returns SQL TIME columns as `datetime.timedelta`, not
    `datetime.time` (a well-known driver quirk) — but every DB row still
    calls it "start_time"/"end_time", so callers reasonably expect a
    `time`. Normalize here once rather than at every call site.
    """
    if isinstance(value, timedelta):
        total_seconds = int(value.total_seconds())
        hours, remainder = divmod(total_seconds, 3600)
        minutes, seconds = divmod(remainder, 60)
        return time(hour=hours % 24, minute=minutes, second=seconds)
    return value


def api_error(http_status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=http_status, detail={"error": {"code": code, "message": message}})


def generate_booking_reference() -> str:
    characters = string.ascii_uppercase + string.digits
    code = "".join(secrets.choice(characters) for _ in range(6))
    return f"CNU-{datetime.now().year}-{code}"


def _add_minutes(hhmm: str, minutes: int) -> str:
    base = datetime.strptime(hhmm, "%H:%M")
    return (base + timedelta(minutes=minutes)).strftime("%H:%M")


def _qualified_barbers(connection, branch_id: int, service_ids: list[int]) -> list[dict]:
    """Active barbers at this branch who offer all these services, ordered by id.

    The ascending-id ordering matters: every code path that locks multiple
    barber rows (see create_appointment) locks them in this same order, so
    two concurrent "no preference" bookings can never deadlock against
    each other.
    """
    marks = ",".join(["%s"] * len(service_ids))
    return fetch_all(
        connection,
        f"""SELECT b.id FROM barbers b
           JOIN barber_services bs ON bs.barber_id = b.id
           WHERE b.branch_id = %s AND b.is_active = 1 AND bs.service_id IN ({marks})
           GROUP BY b.id HAVING COUNT(DISTINCT bs.service_id) = %s
           ORDER BY b.id""",
        (branch_id, *service_ids, len(service_ids)),
    )


def _barber_offers_all(connection, barber_id: int, service_ids: list[int]) -> bool:
    marks = ",".join(["%s"] * len(service_ids))
    row = fetch_one(
        connection,
        f"SELECT COUNT(*) AS n FROM barber_services WHERE barber_id = %s AND service_id IN ({marks})",
        (barber_id, *service_ids),
    )
    return row["n"] == len(service_ids)


def _load_services(connection, service_ids: list[int]) -> list[dict]:
    """The chosen services, in order. Raises if any is missing or switched off."""
    if not 1 <= len(service_ids) <= MAX_SERVICES:
        raise api_error(status.HTTP_400_BAD_REQUEST, "SERVICE_NOT_OFFERED", f"Choose between 1 and {MAX_SERVICES} services.")
    services = []
    for service_id in service_ids:
        service = fetch_one(
            connection,
            "SELECT id, name, duration_minutes, is_active FROM services WHERE id = %s",
            (service_id,),
        )
        if not service:
            raise api_error(status.HTTP_404_NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found.")
        if not service["is_active"]:
            raise api_error(status.HTTP_400_BAD_REQUEST, "SERVICE_INACTIVE", "This service is not currently available.")
        services.append(service)
    return services


def _timing(services: list[dict]) -> tuple[int, int]:
    """(total minutes, minutes between slot starts).

    Starts stay on the single-service grid, so combined bookings fit around
    ordinary ones. For one service both numbers are its duration.
    """
    durations = [s["duration_minutes"] for s in services]
    return sum(durations), min(durations)


# ---------------------------------------------------------------------
# Availability
# ---------------------------------------------------------------------
def _slots_for_barber(connection, barber_id: int, duration_minutes: int, target_date: date, step_minutes: int) -> dict:
    """Returns {'HH:MM': True/False} for every generated slot for one barber."""
    day_of_week = (target_date.weekday() + 1) % 7  # Python Mon=0..Sun=6 -> app 0=Sun..6=Sat

    working_hours = fetch_one(
        connection,
        """SELECT start_time, end_time, is_available
           FROM barber_working_hours
           WHERE barber_id = %s AND day_of_week = %s""",
        (barber_id, day_of_week),
    )
    if not working_hours or not working_hours["is_available"]:
        return {}

    time_off_rows = fetch_all(
        connection,
        """SELECT start_datetime, end_datetime FROM barber_time_off
           WHERE barber_id = %s AND start_datetime < %s AND end_datetime > %s""",
        (barber_id, datetime.combine(target_date + timedelta(days=1), time.min), datetime.combine(target_date, time.min)),
    )

    active_appointments = fetch_all(
        connection,
        """SELECT start_datetime, end_datetime FROM appointments
           WHERE barber_id = %s AND status IN ('BOOKED','CONFIRMED')
             AND start_datetime < %s AND end_datetime > %s""",
        (barber_id, datetime.combine(target_date + timedelta(days=1), time.min), datetime.combine(target_date, time.min)),
    )

    day_start = datetime.combine(target_date, _as_time(working_hours["start_time"]))
    day_end = datetime.combine(target_date, _as_time(working_hours["end_time"]))
    duration = timedelta(minutes=duration_minutes)
    step = timedelta(minutes=step_minutes)
    now = datetime.now()

    result: dict = {}
    cursor_time = day_start
    while cursor_time + duration <= day_end:
        slot_start = cursor_time
        slot_end = cursor_time + duration

        available = slot_start >= now

        if available:
            for off in time_off_rows:
                if off["start_datetime"] < slot_end and off["end_datetime"] > slot_start:
                    available = False
                    break

        if available:
            for appt in active_appointments:
                if appt["start_datetime"] < slot_end and appt["end_datetime"] > slot_start:
                    available = False
                    break

        result[slot_start.strftime("%H:%M")] = available
        cursor_time += step

    return result


def calculate_availability(
    connection,
    branch_id: int,
    barber_id: Optional[int],
    service_ids: list[int],
    target_date: date,
) -> dict:
    """
    barber_id=None means "no preference": a slot is available if AT LEAST
    ONE qualified barber at the branch is free for it. The specific barber
    who ends up assigned is decided at booking time, not here.
    """
    service_ids = list(dict.fromkeys(service_ids))
    duration_minutes, step_minutes = _timing(_load_services(connection, service_ids))
    service_id = service_ids[0]

    if barber_id is not None:
        barber = fetch_one(
            connection,
            "SELECT id, branch_id, is_active FROM barbers WHERE id = %s",
            (barber_id,),
        )
        if not barber:
            raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")
        if not barber["is_active"]:
            raise api_error(status.HTTP_400_BAD_REQUEST, "BARBER_INACTIVE", "This barber is not currently active.")
        if barber["branch_id"] != branch_id:
            raise api_error(status.HTTP_400_BAD_REQUEST, "BARBER_BRANCH_MISMATCH", "Barber does not belong to this branch.")

        if not _barber_offers_all(connection, barber_id, service_ids):
            raise api_error(status.HTTP_400_BAD_REQUEST, "SERVICE_NOT_OFFERED", "This barber does not offer the selected services.")

        per_barber = _slots_for_barber(connection, barber_id, duration_minutes, target_date, step_minutes)
        slots = [
            {"start": start, "end": _add_minutes(start, duration_minutes), "available": available}
            for start, available in sorted(per_barber.items())
        ]
        return {
            "date": target_date,
            "barber_id": barber_id,
            "service_id": service_id,
            "duration_minutes": duration_minutes,
            "slots": slots,
        }

    # --- "no preference" — aggregate across every qualified barber -----
    candidates = _qualified_barbers(connection, branch_id, service_ids)
    if not candidates:
        raise api_error(
            status.HTTP_400_BAD_REQUEST,
            "SERVICE_NOT_OFFERED",
            "No barber at this branch currently offers the selected service.",
        )

    combined: dict = {}
    for candidate in candidates:
        per_barber = _slots_for_barber(connection, candidate["id"], duration_minutes, target_date, step_minutes)
        for slot_start, available in per_barber.items():
            combined[slot_start] = combined.get(slot_start, False) or available

    slots = [
        {"start": start, "end": _add_minutes(start, duration_minutes), "available": available}
        for start, available in sorted(combined.items())
    ]
    return {
        "date": target_date,
        "barber_id": None,
        "service_id": service_id,
        "duration_minutes": duration_minutes,
        "slots": slots,
    }


# ---------------------------------------------------------------------
# Booking creation — the race-safe transactional flow
# ---------------------------------------------------------------------
def _find_booking_conflict(connection, barber_id: int, day_of_week: int, start_dt: datetime, end_dt: datetime,
                           step_minutes: int) -> Optional[HTTPException]:
    """
    Checks working hours, time-off and overlapping appointments for one
    barber/time combination. Returns None if the barber is free, or an
    HTTPException describing the conflict otherwise. Does NOT raise or
    roll back — the caller decides whether to propagate it (specific-barber
    booking) or try the next candidate (no-preference booking).
    """
    working_hours = fetch_one(
        connection,
        """SELECT start_time, end_time, is_available FROM barber_working_hours
           WHERE barber_id = %s AND day_of_week = %s""",
        (barber_id, day_of_week),
    )
    if not working_hours or not working_hours["is_available"]:
        return api_error(status.HTTP_400_BAD_REQUEST, "OUTSIDE_WORKING_HOURS", "The barber does not work on the selected day.")

    working_start = datetime.combine(start_dt.date(), _as_time(working_hours["start_time"]))
    working_end = datetime.combine(start_dt.date(), _as_time(working_hours["end_time"]))
    if start_dt < working_start or end_dt > working_end:
        return api_error(status.HTTP_400_BAD_REQUEST, "OUTSIDE_WORKING_HOURS", "The selected time is outside the barber's working hours.")
    if (start_dt - working_start) % timedelta(minutes=step_minutes):
        return api_error(status.HTTP_400_BAD_REQUEST, "OUTSIDE_WORKING_HOURS", "Please choose one of the listed time slots.")

    time_off_conflict = fetch_one(
        connection,
        """SELECT id FROM barber_time_off
           WHERE barber_id = %s AND start_datetime < %s AND end_datetime > %s
           LIMIT 1""",
        (barber_id, end_dt, start_dt),
    )
    if time_off_conflict:
        return api_error(status.HTTP_400_BAD_REQUEST, "BARBER_TIME_OFF", "The barber is unavailable at the selected time.")

    overlap = fetch_one(
        connection,
        """SELECT id FROM appointments
           WHERE barber_id = %s AND status IN ('BOOKED','CONFIRMED')
             AND start_datetime < %s AND end_datetime > %s
           LIMIT 1""",
        (barber_id, end_dt, start_dt),
    )
    if overlap:
        return api_error(status.HTTP_409_CONFLICT, "BOOKING_CONFLICT", "The selected time is no longer available.")

    return None


def create_appointment(payload) -> dict:
    """
    payload: schemas.AppointmentCreate (payload.barber_id may be None)

    Runs the full validate-lock-check-insert sequence inside a single
    MySQL transaction.

    - If payload.barber_id is set: that barber's row is locked with
      SELECT ... FOR UPDATE and validated/checked as before.
    - If payload.barber_id is None ("no preference"): every active barber
      at the branch who offers the service is a candidate. Candidates are
      locked and checked in ascending-id order (consistent across all
      concurrent "no preference" bookings, so this can never deadlock)
      until one that is free for the requested time is found and assigned.
      If none are free, the booking fails with 409 BOOKING_CONFLICT — the
      same outcome a customer would get if they'd picked a specific,
      already-booked barber.
    """
    connection = get_connection()
    try:
        connection.begin()

        branch = fetch_one(
            connection,
            "SELECT id, name, is_active FROM branches WHERE id = %s",
            (payload.branch_id,),
        )
        if not branch or not branch["is_active"]:
            connection.rollback()
            raise api_error(status.HTTP_400_BAD_REQUEST, "BRANCH_INACTIVE", "This branch is not currently available.")

        service_ids = payload.service_ids
        try:
            services = _load_services(connection, service_ids)
        except HTTPException:
            connection.rollback()
            raise
        duration_minutes, step_minutes = _timing(services)

        start_dt = normalize_to_shop_local(payload.start_datetime)
        if start_dt <= datetime.now():
            connection.rollback()
            raise api_error(status.HTTP_400_BAD_REQUEST, "APPOINTMENT_IN_PAST", "Appointment time must be in the future.")
        end_dt = start_dt + timedelta(minutes=duration_minutes)
        day_of_week = (start_dt.weekday() + 1) % 7

        if payload.barber_id is not None:
            # --- customer picked a specific barber ------------------------
            barber = fetch_one(
                connection,
                "SELECT id, branch_id, is_active FROM barbers WHERE id = %s FOR UPDATE",
                (payload.barber_id,),
            )
            if not barber:
                connection.rollback()
                raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")
            if not barber["is_active"]:
                connection.rollback()
                raise api_error(status.HTTP_400_BAD_REQUEST, "BARBER_INACTIVE", "This barber is not currently active.")
            if barber["branch_id"] != payload.branch_id:
                connection.rollback()
                raise api_error(status.HTTP_400_BAD_REQUEST, "BARBER_BRANCH_MISMATCH", "Barber does not belong to the selected branch.")

            if not _barber_offers_all(connection, payload.barber_id, service_ids):
                connection.rollback()
                raise api_error(status.HTTP_400_BAD_REQUEST, "SERVICE_NOT_OFFERED", "This barber does not offer the selected services.")

            conflict = _find_booking_conflict(connection, payload.barber_id, day_of_week, start_dt, end_dt, step_minutes)
            if conflict is not None:
                connection.rollback()
                raise conflict

            assigned_barber_id = payload.barber_id

        else:
            # --- "no preference" — auto-assign any qualified, free barber -
            candidates = _qualified_barbers(connection, payload.branch_id, service_ids)
            if not candidates:
                connection.rollback()
                raise api_error(
                    status.HTTP_400_BAD_REQUEST,
                    "SERVICE_NOT_OFFERED",
                    "No barber at this branch currently offers the selected service.",
                )

            assigned_barber_id = None
            for candidate in candidates:
                # Lock each candidate as we probe it — ascending id order,
                # matching _qualified_barbers, is what keeps this deadlock-free
                # against other concurrent "no preference" bookings.
                fetch_one(connection, "SELECT id FROM barbers WHERE id = %s FOR UPDATE", (candidate["id"],))
                conflict = _find_booking_conflict(connection, candidate["id"], day_of_week, start_dt, end_dt, step_minutes)
                if conflict is None:
                    assigned_barber_id = candidate["id"]
                    break

            if assigned_barber_id is None:
                connection.rollback()
                raise api_error(
                    status.HTTP_409_CONFLICT,
                    "BOOKING_CONFLICT",
                    "No barber is available at the selected time. Please choose another time.",
                )

        # Customer: no account, email is not unique — insert a fresh row each booking.
        customer_id = execute(
            connection,
            """INSERT INTO customers (first_name, last_name, email, phone)
               VALUES (%s, %s, %s, %s)""",
            (payload.customer.first_name, payload.customer.last_name, payload.customer.email, payload.customer.phone),
        )

        booking_reference = None
        appointment_id = None
        for _ in range(5):
            candidate_ref = generate_booking_reference()
            try:
                appointment_id = execute(
                    connection,
                    """INSERT INTO appointments
                       (booking_reference, customer_id, barber_id, service_id, branch_id,
                        start_datetime, end_datetime, status, customer_notes)
                       VALUES (%s, %s, %s, %s, %s, %s, %s, 'BOOKED', %s)""",
                    (candidate_ref, customer_id, assigned_barber_id, payload.service_id, payload.branch_id,
                     start_dt, end_dt, payload.customer_notes),
                )
                booking_reference = candidate_ref
                break
            except Exception as exc:  # duplicate booking_reference -> retry
                if "Duplicate entry" in str(exc):
                    continue
                connection.rollback()
                raise

        if booking_reference is None:
            connection.rollback()
            raise api_error(status.HTTP_500_INTERNAL_SERVER_ERROR, "REFERENCE_GENERATION_FAILED", "Could not generate a unique booking reference. Please try again.")

        save_services(connection, appointment_id, service_ids)

        execute(
            connection,
            """INSERT INTO appointment_status_history (appointment_id, old_status, new_status, notes)
               VALUES (%s, NULL, 'BOOKED', 'Appointment created')""",
            (appointment_id,),
        )

        notification_message = (
            f"Hi {payload.customer.first_name}, your appointment is confirmed for "
            f"{start_dt.strftime('%A %d %B %Y at %H:%M')}. Reference: {booking_reference}."
        )
        execute(
            connection,
            """INSERT INTO notifications
               (appointment_id, customer_id, type, channel, recipient, subject, message, status)
               VALUES (%s, %s, 'BOOKING_CONFIRMATION', 'EMAIL', %s, %s, %s, 'PENDING')""",
            (appointment_id, customer_id, payload.customer.email, "Your booking is confirmed", notification_message),
        )

        if settings.OWNER_NOTIFICATION_EMAIL:
            owner_message = "\n".join([
                f"New booking {booking_reference}",
                f"When: {start_dt.strftime('%A %d %B %Y at %H:%M')}",
                f"Branch: {branch['name']}",
                f"Services: {', '.join(x['name'] for x in services)}",
                f"Customer: {payload.customer.first_name} {payload.customer.last_name}",
                f"Phone: {payload.customer.phone}",
                f"Email: {payload.customer.email}",
                f"Notes: {payload.customer_notes or '-'}",
            ])
            execute(
                connection,
                """INSERT INTO notifications
                   (appointment_id, customer_id, type, channel, recipient, subject, message, status)
                   VALUES (%s, %s, 'BOOKING_ALERT', 'EMAIL', %s, %s, %s, 'PENDING')""",
                (appointment_id, customer_id, settings.OWNER_NOTIFICATION_EMAIL,
                 f"New booking {booking_reference}", owner_message),
            )

        connection.commit()

        return {
            "id": appointment_id,
            "booking_reference": booking_reference,
            "customer_id": customer_id,
            "barber_id": assigned_barber_id,
            "service_id": payload.service_id,
            "service_ids": service_ids,
            "branch_id": payload.branch_id,
            "start_datetime": start_dt,
            "end_datetime": end_dt,
            "status": "BOOKED",
            "customer_notes": payload.customer_notes,
            "created_at": datetime.now(),
        }

    except HTTPException:
        raise
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
