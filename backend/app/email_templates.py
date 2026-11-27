"""
HTML versions of the booking emails. Table layout and inline styles, because
email apps ignore most modern CSS. Every value is escaped: names and notes
are typed by the public.
"""
from html import escape
from typing import Optional
from urllib.parse import quote

INK = "#1c1917"
GOLD = "#a16207"
CREAM = "#faf8f4"
MUTED = "#78716c"
SERIF = "Georgia,'Times New Roman',serif"
SANS = "Helvetica,Arial,sans-serif"

HEADINGS = {
    "BOOKING_CONFIRMATION": ("You're booked in", "Thank you, {first}. We look forward to seeing you."),
    "BOOKING_ALERT": ("New booking", "{first} {last} has just booked an appointment."),
    "BOOKING_CANCELLED": (
        "Appointment cancelled",
        "Sorry, {first}. We have had to cancel this appointment. Please book another time.",
    ),
    "BARBER_UNAVAILABLE": (
        "Appointment cancelled",
        "Sorry, {first}. We have had to cancel this appointment. "
        "Please book another time.",
    ),
}


def _row(label: str, value: Optional[str]) -> str:
    if not value:
        return ""
    return (
        f'<tr><td style="padding:12px 0;border-bottom:1px solid #e7e0d4;color:{MUTED};font:14px {SANS};'
        f'vertical-align:top;width:34%">{escape(label)}</td>'
        f'<td style="padding:12px 0;border-bottom:1px solid #e7e0d4;color:{INK};font:600 14px {SANS};'
        f'text-align:right">{escape(str(value))}</td></tr>'
    )


def render(kind: str, booking: dict) -> Optional[str]:
    """booking: one row of appointment details. Returns None for unknown kinds."""
    if kind not in HEADINGS:
        return None
    title, intro = HEADINGS[kind]
    intro = intro.format(first=booking["first_name"], last=booking["last_name"])

    address = ", ".join(filter(None, [booking["address_line1"], booking["city"], booking["postcode"]]))
    start = booking["start_datetime"]
    when = f"{start:%A} {start.day} {start:%B %Y} at {start:%H:%M}"
    if booking["price_type"] == "FIXED" and booking["price"] is not None:
        price = f"£{float(booking['price']):.2f}"
    else:
        price = "Ask in shop"

    rows = [
        _row("When", when),
        _row("Service", booking["service_name"]),
        _row("Price", price),
        _row("Branch", booking["branch_name"]),
        _row("Address", address),
        _row("Branch phone", booking["branch_phone"]),
    ]
    if kind == "BOOKING_ALERT":
        rows += [
            _row("Customer", f"{booking['first_name']} {booking['last_name']}"),
            _row("Phone", booking["phone"]),
            _row("Email", booking["email"]),
            _row("Notes", booking["customer_notes"]),
        ]

    button = ""
    if kind == "BOOKING_CONFIRMATION":
        directions = f"https://www.google.com/maps/dir/?api=1&destination={quote(address)}"
        button = (
            f'<tr><td align="center" style="padding:28px 32px 0">'
            f'<a href="{escape(directions)}" style="display:inline-block;background:{GOLD};color:#ffffff;'
            f'font:600 13px {SANS};letter-spacing:1px;text-transform:uppercase;text-decoration:none;'
            f'padding:14px 30px;border-radius:30px">Get directions</a></td></tr>'
            f'<tr><td align="center" style="padding:20px 32px 0;color:{MUTED};font:13px/1.6 {SANS}">'
            f"Need to change or cancel? Please call the branch and quote your reference.</td></tr>"
        )

    if kind == "BOOKING_ALERT" and booking.get("confirm_url"):
        links = "".join(
            f'<a href="{escape(url)}" style="display:inline-block;background:{colour};color:#ffffff;'
            f'font:600 14px {SANS};text-decoration:none;padding:14px 32px;border-radius:30px;margin:6px">{label}</a>'
            for label, url, colour in (
                ("Confirm", booking["confirm_url"], "#166534"),
                ("Cancel", booking["cancel_url"], "#b91c1c"),
            )
        )
        button = f'<tr><td align="center" style="padding:26px 20px 0">{links}</td></tr>'

    return f"""<!doctype html>
<html lang="en"><body style="margin:0;padding:0;background:{CREAM}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{CREAM}">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e7e0d4;border-radius:16px;overflow:hidden">
<tr><td align="center" style="background:{INK};padding:28px 24px">
<div style="color:#ffffff;font:26px {SERIF};letter-spacing:2px">CNU BARBERS</div>
<div style="color:{GOLD};font:11px {SANS};letter-spacing:4px;margin-top:8px">ILFORD &amp; BARKING</div>
</td></tr>
<tr><td align="center" style="padding:32px 32px 0">
<div style="color:{INK};font:28px {SERIF}">{escape(title)}</div>
<div style="color:{MUTED};font:15px/1.6 {SANS};margin-top:10px">{escape(intro)}</div>
</td></tr>
<tr><td align="center" style="padding:24px 32px 0">
<div style="border:1px dashed {GOLD};border-radius:12px;padding:14px">
<div style="color:{MUTED};font:11px {SANS};letter-spacing:3px">BOOKING REFERENCE</div>
<div style="color:{GOLD};font:24px {SERIF};letter-spacing:1px;margin-top:4px">{escape(booking['booking_reference'])}</div>
</div></td></tr>
<tr><td style="padding:16px 32px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{''.join(rows)}</table>
</td></tr>
{button}
<tr><td align="center" style="padding:28px 32px;color:{MUTED};font:12px {SANS}">CNU Barbers</td></tr>
</table>
</td></tr></table>
</body></html>"""
