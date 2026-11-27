"""
Confirm / Cancel from the owner's new-booking email.

Each link carries a signed token for one appointment. Opening a link only
shows a page: email scanners open links by themselves, so nothing changes
until the button on that page is pressed (POST).
"""
from datetime import datetime, timedelta, timezone
from html import escape
from typing import Literal, Optional

from fastapi import APIRouter, BackgroundTasks
from fastapi.responses import HTMLResponse
from jose import JWTError, jwt

from app.config import settings
from app.database import execute, fetch_one, get_db
from app.notifications import send_notification_background

router = APIRouter(prefix="/api/owner", tags=["owner"])

PURPOSE = "owner-action"
Action = Literal["confirm", "cancel"]
# Which statuses each action can be applied to, and what it results in.
RULES = {"confirm": (("BOOKED",), "CONFIRMED"), "cancel": (("BOOKED", "CONFIRMED"), "CANCELLED")}


def action_urls(appointment_id: int, start: datetime) -> dict:
    """Links for the owner email. The token stops working a day after the appointment."""
    expires = max(start + timedelta(days=1), datetime.now() + timedelta(days=1))
    token = jwt.encode(
        {"purpose": PURPOSE, "appointment": appointment_id, "exp": expires.astimezone(timezone.utc)},
        settings.SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    base = f"{settings.API_PUBLIC_URL}/api/owner/booking/{token}"
    return {"confirm_url": f"{base}?action=confirm", "cancel_url": f"{base}?action=cancel"}


def _appointment_id(token: str) -> Optional[int]:
    try:
        data = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except JWTError:
        return None
    return data.get("appointment") if data.get("purpose") == PURPOSE else None


def _load(conn, appointment_id: int, lock: bool = False) -> Optional[dict]:
    if lock:
        fetch_one(conn, "SELECT id FROM appointments WHERE id = %s FOR UPDATE", (appointment_id,))
    return fetch_one(
        conn,
        """SELECT a.id, a.booking_reference, a.status, a.start_datetime, a.customer_id,
                  c.first_name, c.last_name, c.email, c.phone,
                  s.name AS service_name, br.name AS branch_name
           FROM appointments a
           JOIN customers c ON c.id = a.customer_id
           JOIN services s ON s.id = a.service_id
           JOIN branches br ON br.id = a.branch_id
           WHERE a.id = %s""",
        (appointment_id,),
    )


def _page(title: str, message: str = "", booking: Optional[dict] = None, button: str = "", code: int = 200):
    details = ""
    if booking:
        lines = [
            booking["booking_reference"],
            f"{booking['start_datetime']:%A %d %B %Y at %H:%M}",
            f"{booking['service_name']} · {booking['branch_name']}",
            f"{booking['first_name']} {booking['last_name']} · {booking['phone']}",
        ]
        details = "".join(f"<p style='margin:6px 0'>{escape(str(line))}</p>" for line in lines)
    html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>{escape(title)} | CNU Barbers</title></head>
<body style="margin:0;background:#faf8f4;color:#1c1917;font:16px/1.5 Helvetica,Arial,sans-serif">
<div style="max-width:420px;margin:40px auto;padding:28px;background:#fff;border:1px solid #e7e0d4;border-radius:16px;text-align:center">
<h1 style="font:26px Georgia,serif;margin:0 0 12px">{escape(title)}</h1>
<p style="color:#78716c">{escape(message)}</p>{details}{button}</div></body></html>"""
    return HTMLResponse(html, status_code=code,
                        headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})


def _blocked(booking: dict, action: str) -> Optional[str]:
    if booking["status"] not in RULES[action][0]:
        return f"This booking is already {booking['status'].replace('_', ' ').lower()}."
    if booking["start_datetime"] <= datetime.now():
        return "This appointment time has passed."
    return None


def _invalid():
    return _page("Link not valid", "This link is invalid or has expired. Use the admin dashboard instead.", code=404)


@router.get("/booking/{token}", response_class=HTMLResponse)
def show(token: str, action: Action):
    appointment_id = _appointment_id(token)
    if appointment_id is None:
        return _invalid()
    with get_db() as conn:
        booking = _load(conn, appointment_id)
    if not booking:
        return _invalid()
    reason = _blocked(booking, action)
    if reason:
        return _page("Nothing to do", reason, booking)

    cancel = action == "cancel"
    label = "Yes, cancel this booking" if cancel else "Confirm this booking"
    button = (
        f"<form method='post' action='?action={action}' style='margin-top:22px'>"
        f"<button style='border:0;border-radius:30px;padding:14px 28px;color:#fff;font-weight:600;"
        f"font-size:15px;cursor:pointer;background:{'#b91c1c' if cancel else '#166534'}'>{label}</button></form>"
    )
    message = "The customer will be emailed and the time becomes free again." if cancel else ""
    return _page("Cancel booking?" if cancel else "Confirm booking", message, booking, button)


@router.post("/booking/{token}", response_class=HTMLResponse)
def apply(token: str, action: Action, background_tasks: BackgroundTasks):
    appointment_id = _appointment_id(token)
    if appointment_id is None:
        return _invalid()

    notification_id = None
    with get_db() as conn:
        booking = _load(conn, appointment_id, lock=True)
        if not booking:
            return _invalid()
        reason = _blocked(booking, action)
        if reason:
            return _page("Nothing to do", reason, booking)

        new_status = RULES[action][1]
        execute(conn, "UPDATE appointments SET status = %s WHERE id = %s", (new_status, appointment_id))
        execute(
            conn,
            """INSERT INTO appointment_status_history (appointment_id, old_status, new_status, notes)
               VALUES (%s, %s, %s, 'From owner email')""",
            (appointment_id, booking["status"], new_status),
        )
        if action == "cancel":
            message = (
                f"Hi {booking['first_name']}, we're sorry, your appointment on "
                f"{booking['start_datetime']:%A %d %B %Y at %H:%M} (ref {booking['booking_reference']}) "
                f"has been cancelled. Please book another time."
            )
            notification_id = execute(
                conn,
                """INSERT INTO notifications
                   (appointment_id, customer_id, type, channel, recipient, subject, message, status)
                   VALUES (%s, %s, 'BOOKING_CANCELLED', 'EMAIL', %s, %s, %s, 'PENDING')""",
                (appointment_id, booking["customer_id"], booking["email"], "Your appointment was cancelled", message),
            )

    # Sent after the transaction above has committed.
    if notification_id:
        background_tasks.add_task(send_notification_background, notification_id)
        return _page("Booking cancelled", "The customer is being emailed.", booking)
    return _page("Booking confirmed", "Nothing else to do.", booking)
