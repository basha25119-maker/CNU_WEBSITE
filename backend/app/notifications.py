"""
Notification sending — intentionally isolated in one small module so the
provider (email/SMS) can be swapped later without touching booking logic.

The booking/time-off transactions only ever INSERT a notification row with
status = PENDING. Actual sending happens afterwards, via FastAPI
BackgroundTasks, so a slow/failing email provider never blocks or aborts
a database transaction.
"""
import os

import httpx

from app.database import execute, fetch_one, get_db
from app.email_templates import render


def send_notification_background(notification_id: int) -> None:
    """
    Sends (or simulates sending) a single notification and updates its
    status to SENT or FAILED. Called via BackgroundTasks after commit.
    """
    with get_db() as conn:
        notification = fetch_one(conn, "SELECT * FROM notifications WHERE id = %s", (notification_id,))
        if not notification:
            return

        try:
            notification["html"] = _build_html(conn, notification)
            _dispatch(notification)
            execute(
                conn,
                "UPDATE notifications SET status = 'SENT', sent_at = NOW() WHERE id = %s",
                (notification_id,),
            )
        except Exception as exc:
            print(f"[notification] id={notification_id} failed: {exc}")
            execute(
                conn,
                "UPDATE notifications SET status = 'FAILED' WHERE id = %s",
                (notification_id,),
            )


def queue_cancellation(conn, appointment_id: int, customer_id: int, first_name: str, email: str,
                       start, reference: str) -> int:
    """Records the cancellation email for the customer; the caller sends it after committing."""
    message = (
        f"Hi {first_name}, we're sorry, your appointment on {start:%A %d %B %Y at %H:%M} "
        f"(ref {reference}) has been cancelled. Please book another time."
    )
    return execute(
        conn,
        """INSERT INTO notifications
           (appointment_id, customer_id, type, channel, recipient, subject, message, status)
           VALUES (%s, %s, 'BOOKING_CANCELLED', 'EMAIL', %s, %s, %s, 'PENDING')""",
        (appointment_id, customer_id, email, "Your appointment was cancelled", message),
    )


def _build_html(conn, notification: dict):
    """Styled version of the email, or None to send the plain text only."""
    if not notification.get("appointment_id"):
        return None
    try:
        details = fetch_one(
            conn,
            """SELECT a.id AS appointment_id, a.booking_reference, a.start_datetime, a.customer_notes,
                      c.first_name, c.last_name, c.email, c.phone,
                      s.name AS service_name, s.price, s.price_type,
                      br.name AS branch_name, br.address_line1, br.city, br.postcode, br.phone AS branch_phone
               FROM appointments a
               JOIN customers c ON c.id = a.customer_id
               JOIN services s ON s.id = a.service_id
               JOIN branches br ON br.id = a.branch_id
               WHERE a.id = %s""",
            (notification["appointment_id"],),
        )
        if not details:
            return None
        if notification["type"] == "BOOKING_ALERT":
            # Imported here because owner_actions imports this module.
            from app.owner_actions import action_urls

            details.update(action_urls(details["appointment_id"], details["start_datetime"]))
        return render(notification["type"], details)
    except Exception as exc:  # a template problem must not stop the email
        print(f"[notification] id={notification.get('id')} template error: {exc}")
        return None


def _dispatch(notification: dict) -> None:
    """
    Emails go through Resend when EMAIL_PROVIDER=resend. With no provider set
    (local development), and for other channels, the message is only logged.
    Raising marks the notification FAILED.
    """
    provider = os.getenv("EMAIL_PROVIDER", "").strip().lower()
    if notification["channel"] == "EMAIL" and provider:
        if provider != "resend":
            raise ValueError(f"Unsupported EMAIL_PROVIDER: {provider}")
        _send_with_resend(notification)
        return

    print(
        f"[notification] channel={notification['channel']} "
        f"to={notification['recipient']} subject={notification.get('subject')!r} "
        f"message={notification['message']!r}"
    )


def _send_with_resend(notification: dict) -> None:
    sender = os.environ["EMAIL_FROM_ADDRESS"]
    name = os.getenv("EMAIL_FROM_NAME") or "CNU Barbers"
    body = {
        "from": f"{name} <{sender}>",
        "to": [notification["recipient"]],
        "subject": notification.get("subject") or "CNU Barbers",
        "text": notification["message"],
    }
    if notification.get("html"):
        body["html"] = notification["html"]
    response = httpx.post(
        "https://api.resend.com/emails",
        headers={"Authorization": f"Bearer {os.environ['EMAIL_API_KEY']}"},
        json=body,
        timeout=10,
    )
    if response.is_error:
        raise RuntimeError(f"Resend returned {response.status_code}: {response.text}")
