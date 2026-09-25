"""
End-to-end booking flow tests against a live (seeded) database.
Covers the double-booking protection required by REQUIREMENTS.md.
"""
from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _next_available_slot():
    branches = client.get("/api/branches").json()
    branch_id = branches[0]["id"]
    barbers = client.get(f"/api/barbers?branch_id={branch_id}").json()
    barber_id = barbers[0]["id"]
    services = client.get(f"/api/barbers/{barber_id}/services").json()
    service_id = services[0]["id"]

    for days_ahead in range(1, 8):
        target_date = (datetime.now() + timedelta(days=days_ahead)).date().isoformat()
        availability = client.get(
            "/api/availability",
            params={"branch_id": branch_id, "barber_id": barber_id, "service_id": service_id, "date": target_date},
        ).json()
        for slot in availability.get("slots", []):
            if slot["available"]:
                start_dt = f"{target_date}T{slot['start']}:00"
                return branch_id, barber_id, service_id, start_dt
    raise AssertionError("No available slot found in the next 7 days — check seed data / working hours.")


def test_create_appointment_and_lookup_by_reference():
    branch_id, barber_id, service_id, start_dt = _next_available_slot()
    payload = {
        "branch_id": branch_id,
        "barber_id": barber_id,
        "service_id": service_id,
        "start_datetime": start_dt,
        "customer": {"first_name": "Test", "last_name": "User", "email": "test.user@example.com", "phone": "07700900000"},
    }
    response = client.post("/api/appointments", json=payload)
    assert response.status_code == 201
    body = response.json()
    assert body["booking_reference"].startswith("CNU-")
    assert body["status"] == "BOOKED"

    lookup = client.get(f"/api/appointments/{body['booking_reference']}")
    assert lookup.status_code == 200
    assert lookup.json()["id"] == body["id"]


def test_double_booking_same_slot_returns_409():
    branch_id, barber_id, service_id, start_dt = _next_available_slot()
    payload = {
        "branch_id": branch_id,
        "barber_id": barber_id,
        "service_id": service_id,
        "start_datetime": start_dt,
        "customer": {"first_name": "First", "last_name": "Booker", "email": "first@example.com", "phone": "07700900001"},
    }
    first = client.post("/api/appointments", json=payload)
    assert first.status_code == 201

    payload["customer"] = {"first_name": "Second", "last_name": "Booker", "email": "second@example.com", "phone": "07700900002"}
    second = client.post("/api/appointments", json=payload)
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "BOOKING_CONFLICT"
