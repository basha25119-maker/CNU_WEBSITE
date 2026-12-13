"""
Single-admin endpoints. Every route (except /admin/login) requires a
valid bearer token via get_current_admin.

There is exactly ONE admin account in V1 — no roles, no per-branch
permissions, no admin-management endpoints.
"""
import os
import secrets
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, UploadFile, status

from app.booking import SHOP_HOURS, api_error
from app.booking_services import attach_service_ids, describe
from app.database import execute, fetch_all, fetch_one, get_db
from app.notifications import queue_cancellation, send_notification_background
from app.schemas import (
    AdminCreate,
    AdminLogin,
    AdminLoginOut,
    AdminOut,
    AdminUpdate,
    AppointmentOut,
    AppointmentStatusUpdate,
    BarberCreate,
    BarberOut,
    BarberUpdate,
    BranchOut,
    BranchUpdate,
    NotificationOut,
    ServiceCreate,
    ServiceOut,
    ServiceUpdate,
    TimeOffCreate,
    TimeOffOut,
    WorkingHourOut,
    WorkingHoursUpdate,
)
from app.security import create_access_token, get_current_admin, hash_password, verify_password

router = APIRouter(prefix="/api/admin", tags=["admin"])

SERVICE_IMAGES_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "images", "services"
)
MAX_IMAGE_BYTES = 5 * 1024 * 1024
UPLOAD_PREFIX = "upload-"

VALID_STATUS_TRANSITIONS = {"BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"}


# ---------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------
@router.post("/login", response_model=AdminLoginOut)
def admin_login(payload: AdminLogin):
    with get_db() as conn:
        admin = fetch_one(conn, "SELECT * FROM admin_user WHERE email = %s", (payload.email,))

    if not admin or not admin["is_active"] or not verify_password(payload.password, admin["password_hash"]):
        raise api_error(status.HTTP_401_UNAUTHORIZED, "INVALID_CREDENTIALS", "Incorrect email or password.")

    token = create_access_token(admin["id"], admin["email"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "admin": {"id": admin["id"], "name": admin["name"], "email": admin["email"]},
    }


# ---------------------------------------------------------------------
# Admin accounts
# ---------------------------------------------------------------------
@router.get("/admins", response_model=list[AdminOut])
def list_admins(admin=Depends(get_current_admin)):
    with get_db() as conn:
        return fetch_all(conn, "SELECT id, name, email FROM admin_user WHERE is_active = 1 ORDER BY id")


@router.post("/admins", response_model=AdminOut, status_code=status.HTTP_201_CREATED)
def create_admin(payload: AdminCreate, admin=Depends(get_current_admin)):
    email = payload.email.lower()
    with get_db() as conn:
        if fetch_one(conn, "SELECT id FROM admin_user WHERE email = %s", (email,)):
            raise api_error(status.HTTP_409_CONFLICT, "ADMIN_EXISTS", "An admin with that email already exists.")
        admin_id = execute(
            conn,
            "INSERT INTO admin_user (name, email, password_hash, is_active) VALUES (%s, %s, %s, 1)",
            (payload.name, email, hash_password(payload.password)),
        )
    return {"id": admin_id, "name": payload.name, "email": email}


@router.patch("/admins/{admin_id}", response_model=AdminOut)
def update_admin(admin_id: int, payload: AdminUpdate, admin=Depends(get_current_admin)):
    email = payload.email.lower()
    with get_db() as conn:
        if not fetch_one(conn, "SELECT id FROM admin_user WHERE id = %s", (admin_id,)):
            raise api_error(status.HTTP_404_NOT_FOUND, "ADMIN_NOT_FOUND", "Admin not found.")
        if fetch_one(conn, "SELECT id FROM admin_user WHERE email = %s AND id <> %s", (email, admin_id)):
            raise api_error(status.HTTP_409_CONFLICT, "ADMIN_EXISTS", "An admin with that email already exists.")
        execute(conn, "UPDATE admin_user SET name = %s, email = %s WHERE id = %s", (payload.name, email, admin_id))
        if payload.password:
            execute(conn, "UPDATE admin_user SET password_hash = %s WHERE id = %s",
                    (hash_password(payload.password), admin_id))
    return {"id": admin_id, "name": payload.name, "email": email}


@router.delete("/admins/{admin_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_admin(admin_id: int, admin=Depends(get_current_admin)):
    # Blocking self-removal also means there is always at least one admin left.
    if admin_id == admin["id"]:
        raise api_error(status.HTTP_400_BAD_REQUEST, "CANNOT_REMOVE_SELF", "You cannot remove your own account.")
    with get_db() as conn:
        if not fetch_one(conn, "SELECT id FROM admin_user WHERE id = %s", (admin_id,)):
            raise api_error(status.HTTP_404_NOT_FOUND, "ADMIN_NOT_FOUND", "Admin not found.")
        execute(conn, "DELETE FROM admin_user WHERE id = %s", (admin_id,))


# ---------------------------------------------------------------------
# Appointments
# ---------------------------------------------------------------------
@router.get("/appointments", response_model=list[AppointmentOut])
def list_appointments(
    status_filter: Optional[str] = None,
    branch_id: Optional[int] = None,
    barber_id: Optional[int] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    admin=Depends(get_current_admin),
):
    sql = "SELECT * FROM appointments WHERE 1=1"
    params: list = []
    if status_filter:
        sql += " AND status = %s"
        params.append(status_filter)
    if branch_id:
        sql += " AND branch_id = %s"
        params.append(branch_id)
    if barber_id:
        sql += " AND barber_id = %s"
        params.append(barber_id)
    if date_from:
        sql += " AND start_datetime >= %s"
        params.append(date_from)
    if date_to:
        sql += " AND start_datetime <= %s"
        params.append(date_to)
    sql += " ORDER BY start_datetime DESC"

    with get_db() as conn:
        return attach_service_ids(conn, fetch_all(conn, sql, params))


@router.get("/appointments/{appointment_id}", response_model=AppointmentOut)
def get_appointment(appointment_id: int, admin=Depends(get_current_admin)):
    with get_db() as conn:
        appointment = fetch_one(conn, "SELECT * FROM appointments WHERE id = %s", (appointment_id,))
        if appointment:
            attach_service_ids(conn, [appointment])
    if not appointment:
        raise api_error(status.HTTP_404_NOT_FOUND, "APPOINTMENT_NOT_FOUND", "Appointment not found.")
    return appointment


@router.get("/appointments/{appointment_id}/details")
def get_appointment_details(appointment_id: int, admin=Depends(get_current_admin)):
    """One booking with the customer, service, barber, branch and emails."""
    with get_db() as conn:
        details = fetch_one(
            conn,
            """SELECT a.id, a.booking_reference, a.status, a.start_datetime, a.end_datetime,
                      a.customer_notes, a.created_at,
                      c.first_name, c.last_name, c.email, c.phone,
                      TIMESTAMPDIFF(MINUTE, a.start_datetime, a.end_datetime) AS duration_minutes,
                      CONCAT(b.first_name, ' ', b.last_name) AS barber_name,
                      br.name AS branch_name
               FROM appointments a
               JOIN customers c ON c.id = a.customer_id
               JOIN barbers b ON b.id = a.barber_id
               JOIN branches br ON br.id = a.branch_id
               WHERE a.id = %s""",
            (appointment_id,),
        )
        if not details:
            raise api_error(status.HTTP_404_NOT_FOUND, "APPOINTMENT_NOT_FOUND", "Appointment not found.")
        details.update(describe(conn, appointment_id))
        details["emails"] = fetch_all(
            conn,
            "SELECT type, status FROM notifications WHERE appointment_id = %s ORDER BY id",
            (appointment_id,),
        )
    return details


@router.patch("/appointments/{appointment_id}/status", response_model=AppointmentOut)
def update_appointment_status(
    appointment_id: int,
    payload: AppointmentStatusUpdate,
    background_tasks: BackgroundTasks,
    admin=Depends(get_current_admin),
):
    if payload.status not in VALID_STATUS_TRANSITIONS:
        raise api_error(status.HTTP_422_UNPROCESSABLE_ENTITY, "INVALID_STATUS", "Unknown appointment status.")

    with get_db() as conn:
        appointment = fetch_one(conn, "SELECT * FROM appointments WHERE id = %s", (appointment_id,))
        if not appointment:
            raise api_error(status.HTTP_404_NOT_FOUND, "APPOINTMENT_NOT_FOUND", "Appointment not found.")

        execute(conn, "UPDATE appointments SET status = %s WHERE id = %s", (payload.status, appointment_id))
        execute(
            conn,
            """INSERT INTO appointment_status_history (appointment_id, old_status, new_status, notes)
               VALUES (%s, %s, %s, %s)""",
            (appointment_id, appointment["status"], payload.status, payload.notes),
        )
        updated = fetch_one(conn, "SELECT * FROM appointments WHERE id = %s", (appointment_id,))
        attach_service_ids(conn, [updated])

        # Cancelling a booking that is still to come tells the customer.
        notification_id = None
        if (
            payload.status == "CANCELLED"
            and appointment["status"] in ("BOOKED", "CONFIRMED")
            and appointment["start_datetime"] > datetime.now()
        ):
            customer = fetch_one(conn, "SELECT first_name, email FROM customers WHERE id = %s", (appointment["customer_id"],))
            if customer:
                notification_id = queue_cancellation(
                    conn, appointment_id, appointment["customer_id"], customer["first_name"],
                    customer["email"], appointment["start_datetime"], appointment["booking_reference"],
                )

    # Sent once the status change above has been saved.
    if notification_id:
        background_tasks.add_task(send_notification_background, notification_id)

    return updated


# ---------------------------------------------------------------------
# Branches
# ---------------------------------------------------------------------
@router.patch("/branches/{branch_id}", response_model=BranchOut)
def update_branch(branch_id: int, payload: BranchUpdate, admin=Depends(get_current_admin)):
    with get_db() as conn:
        branch = fetch_one(conn, "SELECT * FROM branches WHERE id = %s", (branch_id,))
        if not branch:
            raise api_error(status.HTTP_404_NOT_FOUND, "BRANCH_NOT_FOUND", "Branch not found.")

        fields = payload.model_dump(exclude_unset=True)
        if fields:
            set_clause = ", ".join(f"{key} = %s" for key in fields)
            execute(conn, f"UPDATE branches SET {set_clause} WHERE id = %s", (*fields.values(), branch_id))

        return fetch_one(conn, "SELECT * FROM branches WHERE id = %s", (branch_id,))


# ---------------------------------------------------------------------
# Barbers
# ---------------------------------------------------------------------
@router.get("/barbers", response_model=list[BarberOut])
def list_all_barbers(admin=Depends(get_current_admin)):
    # Includes deactivated barbers, so they can be edited or reactivated.
    with get_db() as conn:
        return fetch_all(conn, "SELECT * FROM barbers ORDER BY first_name, last_name")


@router.post("/barbers", response_model=BarberOut, status_code=status.HTTP_201_CREATED)
def create_barber(payload: BarberCreate, admin=Depends(get_current_admin)):
    with get_db() as conn:
        branch = fetch_one(conn, "SELECT id FROM branches WHERE id = %s", (payload.branch_id,))
        if not branch:
            raise api_error(status.HTTP_400_BAD_REQUEST, "BRANCH_NOT_FOUND", "Branch not found.")

        barber_id = execute(
            conn,
            """INSERT INTO barbers (branch_id, first_name, last_name, email, phone, bio, image_url)
               VALUES (%s, %s, %s, %s, %s, %s, %s)""",
            (payload.branch_id, payload.first_name, payload.last_name, payload.email, payload.phone, payload.bio, payload.image_url),
        )
        for service_id in payload.service_ids:
            execute(conn, "INSERT INTO barber_services (barber_id, service_id) VALUES (%s, %s)", (barber_id, service_id))

        # Without working hours a barber can't be booked: start with shop hours.
        for day, start, end in SHOP_HOURS:
            execute(
                conn,
                """INSERT INTO barber_working_hours (barber_id, day_of_week, start_time, end_time, is_available)
                   VALUES (%s, %s, %s, %s, 1)""",
                (barber_id, day, start, end),
            )

        return fetch_one(conn, "SELECT * FROM barbers WHERE id = %s", (barber_id,))


@router.patch("/barbers/{barber_id}", response_model=BarberOut)
def update_barber(barber_id: int, payload: BarberUpdate, admin=Depends(get_current_admin)):
    with get_db() as conn:
        barber = fetch_one(conn, "SELECT * FROM barbers WHERE id = %s", (barber_id,))
        if not barber:
            raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")

        fields = payload.model_dump(exclude_unset=True, exclude={"service_ids"})
        new_branch = fields.get("branch_id")
        if new_branch is not None and new_branch != barber["branch_id"]:
            if not fetch_one(conn, "SELECT id FROM branches WHERE id = %s", (new_branch,)):
                raise api_error(status.HTTP_400_BAD_REQUEST, "BRANCH_NOT_FOUND", "Branch not found.")
            upcoming = fetch_one(
                conn,
                """SELECT COUNT(*) AS n FROM appointments
                   WHERE barber_id = %s AND status IN ('BOOKED','CONFIRMED') AND start_datetime >= NOW()""",
                (barber_id,),
            )
            if upcoming["n"]:
                raise api_error(
                    status.HTTP_409_CONFLICT,
                    "BARBER_HAS_BOOKINGS",
                    f"This barber has {upcoming['n']} upcoming booking(s) at their current branch. "
                    "Complete or cancel them before moving the barber.",
                )
        if fields:
            set_clause = ", ".join(f"{key} = %s" for key in fields)
            execute(conn, f"UPDATE barbers SET {set_clause} WHERE id = %s", (*fields.values(), barber_id))

        if payload.service_ids is not None:
            execute(conn, "DELETE FROM barber_services WHERE barber_id = %s", (barber_id,))
            for service_id in payload.service_ids:
                execute(conn, "INSERT INTO barber_services (barber_id, service_id) VALUES (%s, %s)", (barber_id, service_id))

        return fetch_one(conn, "SELECT * FROM barbers WHERE id = %s", (barber_id,))


@router.delete("/barbers/{barber_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_barber(barber_id: int, admin=Depends(get_current_admin)):
    with get_db() as conn:
        # Locking the row stops a booking slipping in while we check.
        if not fetch_one(conn, "SELECT id FROM barbers WHERE id = %s FOR UPDATE", (barber_id,)):
            raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")
        upcoming = fetch_one(
            conn,
            """SELECT COUNT(*) AS n FROM appointments
               WHERE barber_id = %s AND status IN ('BOOKED','CONFIRMED') AND start_datetime >= NOW()""",
            (barber_id,),
        )
        if upcoming["n"]:
            raise api_error(
                status.HTTP_409_CONFLICT,
                "BARBER_HAS_BOOKINGS",
                f"This barber has {upcoming['n']} upcoming booking(s). Cancel or complete them before removing.",
            )
        # Past bookings still point at the barber, so keep that record, hidden.
        if fetch_one(conn, "SELECT id FROM appointments WHERE barber_id = %s LIMIT 1", (barber_id,)):
            execute(conn, "UPDATE barbers SET is_active = 0 WHERE id = %s", (barber_id,))
        else:
            execute(conn, "DELETE FROM barbers WHERE id = %s", (barber_id,))


# ---------------------------------------------------------------------
# Working hours
# ---------------------------------------------------------------------
@router.get("/barbers/{barber_id}/working-hours", response_model=list[WorkingHourOut])
def get_working_hours(barber_id: int, admin=Depends(get_current_admin)):
    with get_db() as conn:
        barber = fetch_one(conn, "SELECT id FROM barbers WHERE id = %s", (barber_id,))
        if not barber:
            raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")
        return fetch_all(conn, "SELECT * FROM barber_working_hours WHERE barber_id = %s ORDER BY day_of_week", (barber_id,))


@router.put("/barbers/{barber_id}/working-hours", response_model=list[WorkingHourOut])
def set_working_hours(barber_id: int, payload: WorkingHoursUpdate, admin=Depends(get_current_admin)):
    with get_db() as conn:
        barber = fetch_one(conn, "SELECT id FROM barbers WHERE id = %s", (barber_id,))
        if not barber:
            raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")

        execute(conn, "DELETE FROM barber_working_hours WHERE barber_id = %s", (barber_id,))
        for entry in payload.hours:
            execute(
                conn,
                """INSERT INTO barber_working_hours (barber_id, day_of_week, start_time, end_time, is_available)
                   VALUES (%s, %s, %s, %s, %s)""",
                (barber_id, entry.day_of_week, entry.start_time, entry.end_time, entry.is_available),
            )
        return fetch_all(conn, "SELECT * FROM barber_working_hours WHERE barber_id = %s ORDER BY day_of_week", (barber_id,))


# ---------------------------------------------------------------------
# Time off (sudden leave)
# ---------------------------------------------------------------------
@router.post("/barbers/{barber_id}/time-off", response_model=TimeOffOut, status_code=status.HTTP_201_CREATED)
def create_time_off(barber_id: int, payload: TimeOffCreate, background_tasks: BackgroundTasks, admin=Depends(get_current_admin)):
    from app.database import get_connection

    conn = get_connection()
    try:
        conn.begin()

        barber = fetch_one(conn, "SELECT id FROM barbers WHERE id = %s", (barber_id,))
        if not barber:
            conn.rollback()
            raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")

        time_off_id = execute(
            conn,
            """INSERT INTO barber_time_off (barber_id, start_datetime, end_datetime, reason)
               VALUES (%s, %s, %s, %s)""",
            (barber_id, payload.start_datetime, payload.end_datetime, payload.reason),
        )

        affected = fetch_all(
            conn,
            """SELECT * FROM appointments
               WHERE barber_id = %s AND status IN ('BOOKED','CONFIRMED')
                 AND start_datetime < %s AND end_datetime > %s""",
            (barber_id, payload.end_datetime, payload.start_datetime),
        )

        notification_ids: list[int] = []
        for appt in affected:
            execute(conn, "UPDATE appointments SET status = 'CANCELLED' WHERE id = %s", (appt["id"],))
            execute(
                conn,
                """INSERT INTO appointment_status_history (appointment_id, old_status, new_status, notes)
                   VALUES (%s, %s, 'CANCELLED', 'Barber became unavailable (time-off)')""",
                (appt["id"], appt["status"]),
            )
            customer = fetch_one(conn, "SELECT email, first_name FROM customers WHERE id = %s", (appt["customer_id"],))
            message = (
                f"Hi {customer['first_name']}, unfortunately your appointment on "
                f"{appt['start_datetime'].strftime('%A %d %B %Y at %H:%M')} "
                f"(ref {appt['booking_reference']}) has been cancelled. "
                f"Please rebook at your convenience."
            )
            notification_id = execute(
                conn,
                """INSERT INTO notifications
                   (appointment_id, customer_id, type, channel, recipient, subject, message, status)
                   VALUES (%s, %s, 'BARBER_UNAVAILABLE', 'EMAIL', %s, %s, %s, 'PENDING')""",
                (appt["id"], appt["customer_id"], customer["email"], "Your appointment was cancelled", message),
            )
            notification_ids.append(notification_id)

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    for notification_id in notification_ids:
        background_tasks.add_task(send_notification_background, notification_id)

    return {
        "id": time_off_id,
        "barber_id": barber_id,
        "start_datetime": payload.start_datetime,
        "end_datetime": payload.end_datetime,
        "reason": payload.reason,
        "affected_appointment_ids": [a["id"] for a in affected],
    }


# ---------------------------------------------------------------------
# Services
# ---------------------------------------------------------------------
@router.post("/services", response_model=ServiceOut, status_code=status.HTTP_201_CREATED)
def create_service(payload: ServiceCreate, admin=Depends(get_current_admin)):
    with get_db() as conn:
        service_id = execute(
            conn,
            """INSERT INTO services (category, audience, name, description, duration_minutes, price, price_type, image_url)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
            (payload.category, payload.audience, payload.name, payload.description,
             payload.duration_minutes, payload.price, payload.price_type, payload.image_url),
        )
        execute(
            conn,
            "INSERT INTO barber_services (barber_id, service_id) SELECT id, %s FROM barbers WHERE is_active = 1",
            (service_id,),
        )
        return fetch_one(conn, "SELECT * FROM services WHERE id = %s", (service_id,))


def _image_extension(data: bytes) -> Optional[str]:
    """Decided from the file's own contents, never from its name."""
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


@router.post("/services/{service_id}/image", response_model=ServiceOut)
def upload_service_image(service_id: int, file: UploadFile = File(...), admin=Depends(get_current_admin)):
    data = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise api_error(status.HTTP_400_BAD_REQUEST, "IMAGE_TOO_LARGE", "The photo must be 5 MB or smaller.")
    extension = _image_extension(data)
    if not extension:
        raise api_error(status.HTTP_400_BAD_REQUEST, "IMAGE_TYPE", "Please choose a JPG, PNG or WebP photo.")

    with get_db() as conn:
        service = fetch_one(conn, "SELECT image_url FROM services WHERE id = %s", (service_id,))
        if not service:
            raise api_error(status.HTTP_404_NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found.")

        # A new name each time, so browsers never show the previous photo.
        name = f"{UPLOAD_PREFIX}{service_id}-{secrets.token_hex(6)}.{extension}"
        os.makedirs(SERVICE_IMAGES_DIR, exist_ok=True)
        with open(os.path.join(SERVICE_IMAGES_DIR, name), "wb") as handle:
            handle.write(data)
        execute(conn, "UPDATE services SET image_url = %s WHERE id = %s", (f"/images/services/{name}", service_id))
        updated = fetch_one(conn, "SELECT * FROM services WHERE id = %s", (service_id,))

    # Tidy up the replaced upload. Photos that came with the project are left alone.
    previous = os.path.basename(service["image_url"] or "")
    if previous.startswith(UPLOAD_PREFIX):
        try:
            os.remove(os.path.join(SERVICE_IMAGES_DIR, previous))
        except OSError:
            pass
    return updated


@router.patch("/services/{service_id}", response_model=ServiceOut)
def update_service(service_id: int, payload: ServiceUpdate, admin=Depends(get_current_admin)):
    with get_db() as conn:
        service = fetch_one(conn, "SELECT * FROM services WHERE id = %s", (service_id,))
        if not service:
            raise api_error(status.HTTP_404_NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found.")

        fields = payload.model_dump(exclude_unset=True)
        if fields:
            set_clause = ", ".join(f"{key} = %s" for key in fields)
            execute(conn, f"UPDATE services SET {set_clause} WHERE id = %s", (*fields.values(), service_id))

        return fetch_one(conn, "SELECT * FROM services WHERE id = %s", (service_id,))


# ---------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------
@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(status_filter: Optional[str] = None, admin=Depends(get_current_admin)):
    sql = "SELECT * FROM notifications WHERE 1=1"
    params: list = []
    if status_filter:
        sql += " AND status = %s"
        params.append(status_filter)
    sql += " ORDER BY created_at DESC LIMIT 200"
    with get_db() as conn:
        return fetch_all(conn, sql, params)
