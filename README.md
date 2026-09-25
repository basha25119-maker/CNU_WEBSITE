# CNU Barbers

Full booking system for CNU Barbers (branches in Ilford and Barking): a
FastAPI + PyMySQL backend and a Next.js frontend + admin dashboard.

- **Backend setup: this file, sections 1–7 below.**
- **Frontend setup: [`frontend/README.md`](frontend/README.md)** — run the
  backend first, then the frontend, since it fetches everything live.
- **API contract**: [`frontend.md`](frontend.md) documents every endpoint,
  request/response shape, and the booking-flow business rules.

---

## 1. Backend — FastAPI + PyMySQL

FastAPI + PyMySQL backend for the CNU Barbers booking system, built directly
from `BARBER_SHOP_REQUIREMENTS_PYMYSQL.md`.

- **No ORM, no SQLAlchemy, no Alembic.** The database layer is plain PyMySQL
  with `DictCursor`, parameterized queries, and explicit transactions.
- **No Docker required.** Everything runs with a local Python venv and a
  local (or remote) MySQL 8 / MariaDB instance.
- Double-booking is prevented with an explicit `SELECT ... FOR UPDATE`
  row lock on the barber, inside the same transaction as the availability
  check and the appointment insert.

```
backend/
├── app/
│   ├── main.py            FastAPI app, CORS, global error handling
│   ├── config.py          env-driven settings
│   ├── database.py        PyMySQL connection + fetch/execute helpers
│   ├── security.py        password hashing + JWT admin auth
│   ├── schemas.py         Pydantic request/response models
│   ├── booking.py         availability calculation + booking transaction
│   ├── notifications.py   notification dispatch (console by default)
│   └── routers/
│       ├── public.py      customer-facing endpoints
│       └── admin.py       single-admin endpoints
├── tests/                 pytest suite (health + full booking flow)
├── images/                 static branch/service/barber photos, served at /images (see images/README.md)
├── schema.sql              full MySQL schema
├── seed.py                 seed data (branches, barbers, services, admin)
├── requirements.txt
├── postman_collection.json Postman collection covering every endpoint
└── .env.example
```

---

## 1. Prerequisites

- Python 3.11+
- A MySQL 8 (or MariaDB 10.6+) server you can connect to — local or remote.
  No Docker is needed; a local `mysql`/`mariadb` install works fine.

---

## 2. Setup

### 2.1 Create a virtual environment and install dependencies

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 2.2 Create the database

```bash
mysql -u root -p -e "CREATE DATABASE barber_shop CHARACTER SET utf8mb4;"
```

### 2.3 Configure environment variables

```bash
cp .env.example .env
```

Edit `.env`:

```env
DB_HOST=localhost
DB_PORT=16228          # your MySQL port — default local MySQL is usually 3306,
                        # change this to whatever your server actually uses
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=barber_shop
DB_SSL_CA=              # leave blank for a local/plain server

SECRET_KEY=some-long-random-string
FRONTEND_URL=http://localhost:3000

ADMIN_NAME=Shop Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=ChooseAStrongPassword123!
```

> `DB_PORT` defaults to `16228` to match the original dev setup — if your
> local MySQL runs on the standard port, set `DB_PORT=3306`.

### 2.4 Load the schema

```bash
mysql -h $DB_HOST -P $DB_PORT -u $DB_USER -p $DB_NAME < schema.sql
```

(Or open `schema.sql` in any MySQL GUI/CLI and run it against the empty
`barber_shop` database.)

### 2.5 Insert sample records

`seed.py` inserts realistic sample data using the exact same PyMySQL
connection as the app:

```bash
python seed.py
```

This creates:
- 2 branches
- 8 barbers (4 per branch), each with working hours (Mon–Sat) and a
  subset of services assigned
- 11 services across every required category (haircuts, beard/shave,
  colour, facial, kids, massage, OAP, outdoor, special package)
- **exactly one** admin user, using `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`
- 1 sample appointment for tomorrow, so `/api/admin/appointments` has
  something to show immediately

Re-running `seed.py` is safe for the admin user (it skips creating a
second one) but will insert branches/barbers/services again — for a
clean re-seed, drop and recreate the database first.

### 2.6 Start the API

```bash
uvicorn app.main:app --reload
```

The API is now at `http://localhost:8000`. Interactive docs (Swagger UI)
are at `http://localhost:8000/docs`.

Check it's alive:

```bash
curl http://localhost:8000/api/health
# {"status":"ok","database":true}
```

---

## 3. Testing with Postman

Import `backend/postman_collection.json` into Postman.

1. Set the collection variable `base_url` (default `http://localhost:8000`).
2. Run **Public → List Branches / List Barbers / List Services** to get
   real IDs from your seeded data, and set the `branch_id`, `barber_id`,
   `service_id` collection variables accordingly.
3. Run **Public → Get Availability** for a barber/service/date to find an
   open slot, then run **Public → Create Appointment** — this automatically
   saves the returned `booking_reference` into the collection variable for
   the next request.
4. Run **Admin → Admin Login** with the email/password from your `.env` —
   this automatically saves `admin_token`, which every other Admin request
   sends as `Authorization: Bearer {{admin_token}}`.
5. Try **Admin → Create Barber Time-Off** on a barber with an existing
   booked appointment in that window — the appointment should flip to
   `CANCELLED` and a notification row is created (check the console output
   and **Admin → List Notifications**).

### Quick curl equivalents

```bash
# Health
curl http://localhost:8000/api/health

# Browse
curl http://localhost:8000/api/branches
curl "http://localhost:8000/api/barbers?branch_id=1"
curl http://localhost:8000/api/barbers/1/services

# Availability
curl "http://localhost:8000/api/availability?branch_id=1&barber_id=1&service_id=1&date=2026-09-25"

# Book
curl -X POST http://localhost:8000/api/appointments \
  -H "Content-Type: application/json" \
  -d '{
    "branch_id": 1, "barber_id": 1, "service_id": 1,
    "start_datetime": "2026-09-25T11:00:00",
    "customer": {"first_name":"Jane","last_name":"Doe","email":"jane@example.com","phone":"07700900123"}
  }'

# Admin login
curl -X POST http://localhost:8000/api/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"ChooseAStrongPassword123!"}'

# Admin: list appointments (use the token from the login response)
curl http://localhost:8000/api/admin/appointments \
  -H "Authorization: Bearer <access_token>"
```

---

## 3b. A known-good booking, end to end (if you were hitting errors)

If booking requests were failing — especially around date/time selection —
there were two likely causes, both now fixed:

1. **Timezone bug (fixed).** If a frontend sends `start_datetime` as a
   UTC/"Z"-suffixed ISO string (which JavaScript's `Date.toISOString()`
   always does), the backend used to crash comparing it against its own
   local time, surfacing as a generic `500 INTERNAL_ERROR`. The backend
   now normalizes any timezone-aware datetime to `Europe/London` before
   using it — so sending either a plain local string
   (`"2026-09-28T10:00:00"`) or a UTC one (`"2026-09-28T09:00:00Z"`,
   which is the same instant) both work correctly now.
2. **Picking a combination that was never valid.** The most common
   mistakes:
   - Choosing a **past** date/time.
   - Choosing a **Sunday** — every seeded barber is closed Sundays
     (`day_of_week = 0`); working days are Monday–Saturday.
   - Sending a `start_datetime` that **doesn't exactly match** one of the
     `"available": true` slots `GET /api/availability` just returned —
     slots are fixed 15-minute increments aligned to the barber's working
     hours, not arbitrary times.
   - Booking a **service that barber doesn't offer** (or, with no
     `barber_id`, a service no barber at that branch offers at all) —
     always confirm via `GET /api/barbers/{barber_id}/services` first.

Here's a full, verified-good sequence using the seeded CNU Barbers data
(run `GET /api/branches` and `GET /api/barbers?branch_id=1` yourself
first to confirm the actual IDs in your database — seeded IDs are
usually 1 and 2, but don't assume it):

```bash
# 1. Find the Ilford branch
curl http://localhost:8000/api/branches
# → note its "id", e.g. 1

# 2. See which barbers work there
curl "http://localhost:8000/api/barbers?branch_id=1"
# → note a barber's "id", e.g. 1

# 3. See which services that barber actually offers
curl http://localhost:8000/api/barbers/1/services
# → note a "id", e.g. 1 (must be one of THESE, not just any service)

# 4. Check availability for a real future weekday (Mon–Sat)
curl "http://localhost:8000/api/availability?branch_id=1&barber_id=1&service_id=1&date=2026-09-28"
# → find a slot with "available": true, e.g. {"start":"10:00","end":"10:30"}

# 5. Book EXACTLY that slot's start time
curl -X POST http://localhost:8000/api/appointments \
  -H "Content-Type: application/json" \
  -d '{
    "branch_id": 1, "barber_id": 1, "service_id": 1,
    "start_datetime": "2026-09-28T10:00:00",
    "customer": {"first_name":"Jane","last_name":"Doe","email":"jane@example.com","phone":"07700900123"}
  }'
# → 201, with a booking_reference

# Or the "no preference" equivalent of steps 2–5 — omit barber_id entirely:
curl "http://localhost:8000/api/availability?branch_id=1&service_id=1&date=2026-09-28"
curl -X POST http://localhost:8000/api/appointments \
  -H "Content-Type: application/json" \
  -d '{
    "branch_id": 1, "service_id": 1,
    "start_datetime": "2026-09-28T14:00:00",
    "customer": {"first_name":"Sam","last_name":"NoPref","email":"sam@example.com","phone":"07700900456"}
  }'
```

If a request still fails after following this exact sequence, the
response body's `error.code` (see section 6's error table) tells you
precisely why — it's never a silent/generic failure.

---

## 4. Running the automated tests

The test suite runs real requests against a live, seeded database (steps
2.4–2.6 above must already be done):

```bash
pytest -q
```

Covers: `/api/health`, listing endpoints, structured 404/401 errors, a full
booking → lookup-by-reference flow, and — the critical requirement — that
two requests for the exact same barber/time never both succeed
(`test_double_booking_same_slot_returns_409`).

---

## 5. Images

Branches, services, and barbers each have an optional `image_url` column,
served from a local `images/` folder — no cloud storage, no upload
endpoint. See `backend/images/README.md` for the full workflow; in short:

1. Drop a file into `images/branches/`, `images/services/`, or `images/barbers/`.
2. Set that record's `image_url` via the admin API to the `/images/...` path.
3. It's automatically included in `GET /api/branches`, `/api/services`,
   `/api/barbers` — `null` until set.

`app/main.py` mounts this folder at `/images` and creates it on startup
if missing, so a fresh clone works with every `image_url` simply `null`
until you add real images.

---

## 6. API overview

### Public (no auth)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | DB connectivity check |
| GET | `/api/branches` | list active branches |
| GET | `/api/branches/{id}` | one branch |
| GET | `/api/services` | list services (filter by `category`, `audience`) |
| GET | `/api/services/{id}` | one service |
| GET | `/api/barbers?branch_id=` | list barbers, optionally by branch |
| GET | `/api/barbers/{id}` | one barber |
| GET | `/api/barbers/{id}/services` | services that barber offers |
| GET | `/api/availability?branch_id=&service_id=&date=&barber_id=` | 15-min slots with `available: true/false`. `barber_id` is **optional** — omit it for "no preference" (availability aggregated across every qualified barber at the branch) |
| POST | `/api/appointments` | create a booking (re-validates everything server-side). `barber_id` is **optional** — omit it and the backend auto-assigns any active barber at the branch who offers the service and is free at that time. The response's `barber_id` tells you who got assigned |
| GET | `/api/appointments/{booking_reference}` | look up a booking |

### Admin (Bearer token required, except login)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/admin/login` | returns a JWT `access_token` |
| GET | `/api/admin/appointments` | list, filterable by status/branch/barber/date range |
| GET | `/api/admin/appointments/{id}` | one appointment |
| PATCH | `/api/admin/appointments/{id}/status` | change status (writes history row) |
| POST | `/api/admin/barbers` | create a barber (+ assign services) |
| PATCH | `/api/admin/barbers/{id}` | update a barber (+ reassign services) |
| POST | `/api/admin/barbers/{id}/time-off` | sudden leave — cancels affected bookings & notifies customers |
| GET | `/api/admin/barbers/{id}/working-hours` | get weekly hours |
| PUT | `/api/admin/barbers/{id}/working-hours` | replace weekly hours |
| POST | `/api/admin/services` | create a service |
| PATCH | `/api/admin/services/{id}` | update a service |
| PATCH | `/api/admin/branches/{id}` | update a branch (name, phone, `image_url`, etc.) |
| GET | `/api/admin/notifications` | view notification log |

All errors use the same shape:

```json
{ "error": { "code": "BOOKING_CONFLICT", "message": "The selected time is no longer available." } }
```

Common `error.code` values relevant to booking:

| HTTP | code | Meaning |
|---|---|---|
| 409 | `BOOKING_CONFLICT` | That slot just got taken (or, with no `barber_id`, no barber was free at that exact time) |
| 400 | `APPOINTMENT_IN_PAST` | `start_datetime` is not in the future |
| 400 | `OUTSIDE_WORKING_HOURS` | Barber doesn't work that day, or the time falls outside their hours |
| 400 | `BARBER_TIME_OFF` | Barber has time off covering that slot |
| 400 | `SERVICE_NOT_OFFERED` | That barber (or, with no `barber_id`, no barber at the branch) offers that service |
| 400 | `BARBER_BRANCH_MISMATCH` | The barber doesn't belong to the given branch |
| 404 | `*_NOT_FOUND` | Branch/barber/service/appointment ID doesn't exist |

---

## 7. Known limitations (by design, per requirements)

- Exactly one admin account — no roles, no branch managers.
- No customer accounts, no payments (out of scope for V1).
- Email/SMS sending is a console-log stub by default — wire in a real
  provider inside `app/notifications.py::_dispatch` using `EMAIL_PROVIDER` /
  `EMAIL_API_KEY` from `.env` when ready.
- Rate limiting on public booking endpoints is not implemented — add one
  (e.g. `slowapi`) before exposing this publicly.

---

## 8. Frontend — Next.js

See [`frontend/README.md`](frontend/README.md) for full setup. Quick start
once the backend above is running:

```bash
cd frontend
npm install
cp .env.local.example .env.local   # then edit as needed
npm run dev
```

Frontend runs at `http://localhost:3000` and talks to the backend via
`NEXT_PUBLIC_API_URL` in `.env.local`.

---

## 9. Cloning this repo

`.env` files (real credentials) are gitignored on purpose — only
`.env.example` / `.env.local.example` are committed. After cloning:

```bash
cp backend/.env.example backend/.env        # fill in real DB creds
cp frontend/.env.local.example frontend/.env.local
```

Then follow sections 1–7 (backend) and 8 (frontend) above.
