"""
Minimal smoke tests. These require a running MySQL database that has
already been initialised with schema.sql + seed.py (see README.md).

Run with:
    pytest -q
"""
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_ok():
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] is True


def test_list_branches():
    response = client.get("/api/branches")
    assert response.status_code == 200
    branches = response.json()
    assert isinstance(branches, list)
    assert len(branches) >= 1


def test_list_services():
    response = client.get("/api/services")
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_appointment_not_found_returns_structured_error():
    response = client.get("/api/appointments/CNU-0000-NOTREAL")
    assert response.status_code == 404
    body = response.json()
    assert body["error"]["code"] == "APPOINTMENT_NOT_FOUND"


def test_admin_login_rejects_bad_credentials():
    response = client.post("/api/admin/login", json={"email": "nobody@example.com", "password": "wrong"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_admin_routes_require_auth():
    response = client.get("/api/admin/appointments")
    assert response.status_code == 401
