"""
A booking can hold several services. They are listed in appointment_services;
appointments.service_id keeps the first one. Bookings made before this table
existed have no rows in it, so every reader falls back to that column.
"""
from app.database import execute, fetch_all

MAX_SERVICES = 5


def save_services(conn, appointment_id: int, service_ids: list[int]) -> None:
    for position, service_id in enumerate(service_ids):
        execute(
            conn,
            "INSERT INTO appointment_services (appointment_id, service_id, position) VALUES (%s, %s, %s)",
            (appointment_id, service_id, position),
        )


def attach_service_ids(conn, appointments: list[dict]) -> list[dict]:
    """Adds 'service_ids' to each appointment row."""
    if not appointments:
        return appointments
    ids = [a["id"] for a in appointments]
    rows = fetch_all(
        conn,
        f"SELECT appointment_id, service_id FROM appointment_services "
        f"WHERE appointment_id IN ({','.join(['%s'] * len(ids))}) ORDER BY appointment_id, position",
        ids,
    )
    found: dict = {}
    for row in rows:
        found.setdefault(row["appointment_id"], []).append(row["service_id"])
    for appointment in appointments:
        appointment["service_ids"] = found.get(appointment["id"], [appointment["service_id"]])
    return appointments


def price_text(services: list[dict]) -> str:
    fixed = [float(s["price"]) for s in services if s["price_type"] == "FIXED" and s["price"] is not None]
    if not fixed:
        return "Ask in shop"
    total = f"£{sum(fixed):.2f}"
    return total if len(fixed) == len(services) else f"{total} + ask in shop"


def describe(conn, appointment_id: int) -> dict:
    """{'service_name': 'A, B', 'price_text': '£40.00'} for one appointment."""
    services = fetch_all(
        conn,
        """SELECT s.name, s.price, s.price_type FROM appointment_services x
           JOIN services s ON s.id = x.service_id
           WHERE x.appointment_id = %s ORDER BY x.position""",
        (appointment_id,),
    ) or fetch_all(
        conn,
        """SELECT s.name, s.price, s.price_type FROM appointments a
           JOIN services s ON s.id = a.service_id WHERE a.id = %s""",
        (appointment_id,),
    )
    return {"service_name": ", ".join(s["name"] for s in services), "price_text": price_text(services)}
