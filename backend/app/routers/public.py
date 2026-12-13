"""
Public, unauthenticated endpoints: browsing branches/services/barbers,
checking availability, creating and looking up a booking.
"""
from datetime import date as date_type
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status

from app.booking import api_error, calculate_availability, create_appointment
from app.booking_services import attach_service_ids
from app.database import fetch_all, fetch_one, get_db
from app.notifications import send_notification_background
from app.schemas import AppointmentCreate, AppointmentOut, AvailabilityOut, BarberOut, BranchOut, ServiceOut

router = APIRouter(prefix="/api", tags=["public"])


@router.get("/health")
def health():
    with get_db() as conn:
        row = fetch_one(conn, "SELECT 1 AS ok")
    return {"status": "ok", "database": row["ok"] == 1}


# --- branches ---------------------------------------------------------
@router.get("/branches", response_model=list[BranchOut])
def list_branches():
    with get_db() as conn:
        return fetch_all(conn, "SELECT * FROM branches WHERE is_active = 1 ORDER BY name")


@router.get("/branches/{branch_id}", response_model=BranchOut)
def get_branch(branch_id: int):
    with get_db() as conn:
        branch = fetch_one(conn, "SELECT * FROM branches WHERE id = %s", (branch_id,))
    if not branch:
        raise api_error(status.HTTP_404_NOT_FOUND, "BRANCH_NOT_FOUND", "Branch not found.")
    return branch


# --- services -----------------------------------------------------------
@router.get("/services", response_model=list[ServiceOut])
def list_services(category: Optional[str] = None, audience: Optional[str] = None):
    sql = "SELECT * FROM services WHERE is_active = 1"
    params: list = []
    if category:
        sql += " AND category = %s"
        params.append(category)
    if audience:
        sql += " AND audience = %s"
        params.append(audience)
    sql += " ORDER BY category, name"
    with get_db() as conn:
        return fetch_all(conn, sql, params)


@router.get("/services/{service_id}", response_model=ServiceOut)
def get_service(service_id: int):
    with get_db() as conn:
        service = fetch_one(conn, "SELECT * FROM services WHERE id = %s", (service_id,))
    if not service:
        raise api_error(status.HTTP_404_NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found.")
    return service


# --- barbers --------------------------------------------------------------
@router.get("/barbers", response_model=list[BarberOut])
def list_barbers(branch_id: Optional[int] = Query(default=None)):
    sql = "SELECT * FROM barbers WHERE is_active = 1"
    params: list = []
    if branch_id is not None:
        sql += " AND branch_id = %s"
        params.append(branch_id)
    sql += " ORDER BY first_name, last_name"
    with get_db() as conn:
        return fetch_all(conn, sql, params)


@router.get("/barbers/{barber_id}", response_model=BarberOut)
def get_barber(barber_id: int):
    with get_db() as conn:
        barber = fetch_one(conn, "SELECT * FROM barbers WHERE id = %s", (barber_id,))
    if not barber:
        raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")
    return barber


@router.get("/barbers/{barber_id}/services", response_model=list[ServiceOut])
def get_barber_services(barber_id: int):
    with get_db() as conn:
        barber = fetch_one(conn, "SELECT id FROM barbers WHERE id = %s", (barber_id,))
        if not barber:
            raise api_error(status.HTTP_404_NOT_FOUND, "BARBER_NOT_FOUND", "Barber not found.")
        return fetch_all(
            conn,
            """SELECT s.* FROM services s
               JOIN barber_services bs ON bs.service_id = s.id
               WHERE bs.barber_id = %s AND s.is_active = 1
               ORDER BY s.category, s.name""",
            (barber_id,),
        )


# --- availability -----------------------------------------------------
@router.get("/availability", response_model=AvailabilityOut)
def get_availability(
    branch_id: int = Query(...),
    service_id: list[int] = Query(..., description="Repeat to combine several services."),
    date: date_type = Query(...),
    barber_id: Optional[int] = Query(default=None, description="Omit for 'no preference' — availability across every qualified barber at the branch."),
):
    with get_db() as conn:
        return calculate_availability(conn, branch_id, barber_id, service_id, date)


# --- appointments -------------------------------------------------------
@router.post("/appointments", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
def book_appointment(payload: AppointmentCreate, background_tasks: BackgroundTasks):
    appointment = create_appointment(payload)

    # Send the customer confirmation and the shop's alert asynchronously,
    # outside of the booking transaction.
    with get_db() as conn:
        notifications = fetch_all(
            conn,
            "SELECT id FROM notifications WHERE appointment_id = %s AND status = 'PENDING' ORDER BY id",
            (appointment["id"],),
        )
    for notification in notifications:
        background_tasks.add_task(send_notification_background, notification["id"])

    return appointment


@router.get("/appointments/{booking_reference}", response_model=AppointmentOut)
def get_appointment_by_reference(booking_reference: str):
    with get_db() as conn:
        appointment = fetch_one(conn, "SELECT * FROM appointments WHERE booking_reference = %s", (booking_reference,))
        if appointment:
            attach_service_ids(conn, [appointment])
    if not appointment:
        raise api_error(status.HTTP_404_NOT_FOUND, "APPOINTMENT_NOT_FOUND", "No appointment found for that booking reference.")
    return appointment
