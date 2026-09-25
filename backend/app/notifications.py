"""
Notification sending — intentionally isolated in one small module so the
provider (email/SMS) can be swapped later without touching booking logic.

The booking/time-off transactions only ever INSERT a notification row with
status = PENDING. Actual sending happens afterwards, via FastAPI
BackgroundTasks, so a slow/failing email provider never blocks or aborts
a database transaction.
"""
import os

from app.database import execute, fetch_one, get_db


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
            _dispatch(notification)
            execute(
                conn,
                "UPDATE notifications SET status = 'SENT', sent_at = NOW() WHERE id = %s",
                (notification_id,),
            )
        except Exception:
            execute(
                conn,
                "UPDATE notifications SET status = 'FAILED' WHERE id = %s",
                (notification_id,),
            )


def _dispatch(notification: dict) -> None:
    """
    Placeholder provider integration. If EMAIL_PROVIDER/EMAIL_API_KEY (or the
    SMS equivalents) are not configured, this just logs to the console — which
    is enough for local development and Postman testing.
    """
    email_provider = os.getenv("EMAIL_PROVIDER", "")
    if notification["channel"] == "EMAIL" and email_provider:
        pass  # TODO: integrate Resend/SendGrid/Mailgun/SES here using EMAIL_API_KEY.

    print(
        f"[notification] channel={notification['channel']} "
        f"to={notification['recipient']} subject={notification.get('subject')!r} "
        f"message={notification['message']!r}"
    )
