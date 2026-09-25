# Frontend Build Brief — CNU Barbers Booking Website

This document is the **API contract and non-negotiable business rules**
for building the CNU Barbers customer site and admin dashboard against
the backend already implemented in `backend/`. It intentionally does
**not** prescribe a tech stack, component library, or animation
implementation — that's delegated to whatever design/build tooling is
already set up in this project (e.g. a UI/UX skill and a premium
component-generation MCP). Use those to make the actual design and
technical-stack decisions; use this document for everything about what
the backend expects and returns, and for the handful of product rules
below that must hold regardless of how the UI is built.

If anything here looks ambiguous or out of date next to `backend/app/`,
the code is the source of truth — this file describes it as of the
latest backend changes, but a quick check against `backend/app/schemas.py`
and `backend/app/routers/*.py` never hurts before relying on a detail.

---

## 1. Brand

- **Name: CNU Barbers.** Use it everywhere a shop/org name appears —
  header, footer, page titles, confirmation emails/notifications, meta
  tags. Never invent or reuse a placeholder name.
- Two branches, both already seeded in the backend (confirm live via
  `GET /api/branches` rather than hard-coding these — they're here for
  reference):
  - **CNU Barbers - Ilford** — 124 Woodlands Rd, Ilford IG1 1JP, United Kingdom
  - **CNU Barbers - Barking** — 52 Longbridge Rd, London IG11 8RT, United Kingdom

---

## 2. Non-negotiable product rules

These hold regardless of design system or stack:

- **Light theme only.** No dark mode, and don't default to one via
  `prefers-color-scheme` — including the admin dashboard.
- **Booking flow order is fixed**: Branch → Style/Service → Barber
  preference (optional — "no preference" must be a clearly available,
  first-class option, not hidden) → Date & Time → Customer details →
  Booking confirmation. See section 6.
- **No photographs of barbers' faces**, anywhere. `barber.image_url` (if
  set) should be a shared graphic/texture/pattern, never a real photo of
  a person.
- **Every branch needs an interactive map showing its real location**,
  and clicking a branch must offer directions from the customer's
  current location. See section 7 — this is a functional requirement,
  not a visual nice-to-have.
- **Instagram CTA** somewhere (header/footer/social section), linking to
  an env var — never a hard-coded handle.
- No payment step, no customer accounts — out of scope for this build.

---

## 3. API base & auth

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_INSTAGRAM_URL=https://instagram.com/your_handle_here
```

All endpoints below are relative to `NEXT_PUBLIC_API_URL`.

**Admin auth**: `POST /api/admin/login` → `{ access_token, token_type: "bearer", admin: {...} }`.
Send `Authorization: Bearer <access_token>` on every other `/api/admin/*`
call. On `401`, clear the token and redirect to the admin login screen.
There is exactly **one** admin account — no registration, no roles.

---

## 4. Endpoints

### Public (no auth)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ status, database }` |
| GET | `/api/branches` | active branches, incl. `latitude`/`longitude`/`image_url` |
| GET | `/api/branches/{id}` | one branch |
| GET | `/api/services?category=&audience=` | both params optional — see vocab in section 5 |
| GET | `/api/services/{id}` | one service |
| GET | `/api/barbers?branch_id=` | `branch_id` optional |
| GET | `/api/barbers/{id}` | one barber |
| GET | `/api/barbers/{id}/services` | services THIS barber offers — filter the service picker once a barber is chosen (if the flow lets that happen), and always validate a chosen service against this before booking with a specific barber |
| GET | `/api/availability?branch_id=&service_id=&date=YYYY-MM-DD&barber_id=` | 15-min slots (section 6.2). **`barber_id` is optional** — omit for "no preference" |
| POST | `/api/appointments` | create a booking (section 6.3). **`barber_id` is optional** |
| GET | `/api/appointments/{booking_reference}` | confirmation-page lookup |

### Admin (Bearer token required)

| Method | Path |
|---|---|
| POST | `/api/admin/login` |
| GET | `/api/admin/appointments?status_filter=&branch_id=&barber_id=&date_from=&date_to=` |
| GET | `/api/admin/appointments/{id}` |
| PATCH | `/api/admin/appointments/{id}/status` — `{ "status": "...", "notes": "..." }` |
| PATCH | `/api/admin/branches/{id}` — any subset of branch fields, incl. `image_url` |
| POST | `/api/admin/barbers` |
| PATCH | `/api/admin/barbers/{id}` |
| POST | `/api/admin/barbers/{id}/time-off` — cancels affected bookings & queues customer notifications |
| GET / PUT | `/api/admin/barbers/{id}/working-hours` |
| POST | `/api/admin/services` |
| PATCH | `/api/admin/services/{id}` |
| GET | `/api/admin/notifications?status_filter=` |

---

## 5. Types & vocabularies

```ts
export interface Branch {
  id: number; name: string; address_line1: string; address_line2?: string;
  city: string; postcode: string; phone?: string;
  latitude?: number; longitude?: number;
  image_url: string | null;   // path under the API host, e.g. "/images/branches/ilford.jpg"
  is_active: boolean;
}

export interface Service {
  id: number; category: string; audience: string; name: string;
  description?: string; duration_minutes: number; price?: number;
  price_type: 'FIXED' | 'ASK_IN_SHOP';   // null price + ASK_IN_SHOP => show "Ask in shop", never a price
  image_url: string | null;
  is_active: boolean;
}

export interface Barber {
  id: number; branch_id: number; first_name: string; last_name: string;
  email?: string; phone?: string; bio?: string;
  image_url: string | null;   // never a real photo of the barber — section 2
  is_active: boolean;
}

export interface AvailabilitySlot { start: string; end: string; available: boolean; }
export interface Availability {
  date: string; barber_id: number | null; service_id: number;   // null = "no preference" aggregate
  duration_minutes: number; slots: AvailabilitySlot[];
}

export interface AppointmentCreate {
  branch_id: number;
  barber_id?: number | null;   // omit or null = "no preference" — backend auto-assigns
  service_id: number;
  start_datetime: string;      // ISO — local or UTC both work, see section 6.4
  customer: { first_name: string; last_name: string; email: string; phone: string };
  customer_notes?: string;
}

export interface Appointment {
  id: number; booking_reference: string; customer_id: number;
  barber_id: number; service_id: number; branch_id: number;   // barber_id is always concrete
  start_datetime: string; end_datetime: string;                 // once a booking succeeds — this
  status: 'BOOKED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW'; // is who got assigned
  customer_notes?: string; created_at: string;
}

export interface ApiError { error: { code: string; message: string } }
```

Value vocabularies:
- `services.category`: `SPECIAL_PACKAGE`, `HAIRCUT`, `BEARD_SHAVE`, `COLOUR`, `FACIAL`, `KIDS`, `MASSAGE`, `OAP`, `OUTDOOR`
- `services.audience`: `MEN`, `KIDS`, `OAP`, `ALL`
- `appointments.status`: `BOOKED`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, `NO_SHOW`
- `barber_working_hours.day_of_week`: `0=Sunday … 6=Saturday`

---

## 6. Booking flow — exact contract

**Fixed order: Branch → Style/Service → Barber preference (optional) →
Date & Time → Customer details → Confirmation.** Never force a barber
choice before letting the customer proceed — "no preference" must be at
least as easy to pick as naming a barber.

### 6.1 Filtering services/barbers correctly

If a barber gets picked, validate/filter services against
`GET /api/barbers/{barber_id}/services` — never let a customer reach the
booking step with a barber+service combination that barber doesn't
actually offer (this is re-validated server-side and will be rejected,
but catching it earlier makes for a better flow).

### 6.2 Availability — this is what a premium date/time picker should be built against

```
GET /api/availability?branch_id=1&service_id=2&date=2026-09-28[&barber_id=5]
```

```json
{
  "date": "2026-09-28",
  "barber_id": 5,        // null if barber_id was omitted from the request
  "service_id": 2,
  "duration_minutes": 45,
  "slots": [
    { "start": "10:00", "end": "10:45", "available": true },
    { "start": "10:15", "end": "11:00", "available": false }
  ]
}
```

- Only `available: true` slots are selectable — render others disabled,
  never clickable.
- **Re-fetch on every change** of branch, service, barber (including
  toggling "no preference"), or date — never cache across those changes
  or synthesize slots client-side.
- A date with zero available slots is a normal, expected state — design
  for it explicitly (e.g. "fully booked" / closed that day), not as an
  error or a blank screen. There's no bulk "which days this month have
  availability" endpoint yet — if checking a whole visible month's worth
  of dates for at-a-glance availability turns out to matter for the
  calendar design, ask for that endpoint to be added rather than making
  30 sequential requests per month view.
- The calendar only needs to prevent obviously invalid input (past
  dates) client-side; which days/times are actually bookable is entirely
  determined by this endpoint's response, not by any assumption baked
  into the frontend about which days a shop is open.

### 6.3 Creating the booking

```json
POST /api/appointments
{
  "branch_id": 1,
  "barber_id": 5,               // omit entirely for "no preference"
  "service_id": 2,
  "start_datetime": "2026-09-28T10:00:00",
  "customer": { "first_name": "Jane", "last_name": "Doe", "email": "jane@example.com", "phone": "07700900123" },
  "customer_notes": "optional string"
}
```

`start_datetime` must exactly match one of the slot `start` times just
returned by availability for that date (combined with the date, as a
full ISO datetime) — not an arbitrary time. `end_datetime` is computed
server-side from the service duration; never send it.

On success (`201`), the response's `barber_id` is who was actually
assigned — **show this on the confirmation screen even for a
"no preference" booking**, so the customer knows who to expect. The
`booking_reference` (format `CNU-2026-7K4P9X`-style, exact prefix per
`backend/app/booking.py`) is what `GET /api/appointments/{booking_reference}`
looks up later — display it prominently.

### 6.4 Timezone handling

The backend normalizes any timezone-aware ISO datetime to `Europe/London`
before using it, so `"2026-09-28T10:00:00"` (plain local) and
`"2026-09-28T09:00:00Z"` (UTC, same instant) both work correctly.
Simplest and recommended: build `start_datetime` directly from the
selected date + the slot's `start` string as a **plain local string with
no `Z`/offset suffix** (`` `${date}T${slot.start}:00` ``) — this sends
exactly the wall-clock time the customer picked with zero ambiguity.
Avoid `Date.toISOString()` for this field unless you're deliberately
handling the UTC conversion; both approaches work, but the plain-local
form is simpler to reason about.

### 6.5 Error handling

Every error, from every endpoint, has this shape:

```json
{ "error": { "code": "BOOKING_CONFLICT", "message": "The selected time is no longer available." } }
```

| HTTP | code | When | Suggested UI |
|---|---|---|---|
| 409 | `BOOKING_CONFLICT` | Slot taken between check and submit, or (no-preference) nobody was free after all | "That time was just taken" — refresh availability, let them re-pick |
| 400 | `APPOINTMENT_IN_PAST` | Clock skew or a stale slot | Refresh availability |
| 400 | `OUTSIDE_WORKING_HOURS`, `BARBER_TIME_OFF` | Shouldn't normally be reachable if availability was fetched correctly | Refresh availability, generic message |
| 400 | `SERVICE_NOT_OFFERED` | Barber (or branch, for no-preference) doesn't do that service | Shouldn't be reachable if 6.1 was followed — generic fallback message |
| 400 | `BARBER_BRANCH_MISMATCH`, `BARBER_INACTIVE`, `BRANCH_INACTIVE`, `SERVICE_INACTIVE` | Stale selection | Generic fallback message using `message` |
| 404 | `*_NOT_FOUND` | Bad/stale ID | Generic "not found" |
| 401 | `UNAUTHENTICATED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS` | Admin auth | Redirect to admin login, clear token |
| 422 | validation errors | Malformed request | Field-level errors (should be rare if client-side validation matches section 5's types) |
| 500 | `INTERNAL_ERROR` | Unexpected | Generic "something went wrong, try again" |

### 6.6 A known-good request sequence (for your own testing/debugging)

Useful for confirming the frontend is actually sending what the backend
expects, independent of any UI bug:

```bash
curl http://localhost:8000/api/branches                              # get a real branch id
curl "http://localhost:8000/api/barbers?branch_id=<id>"               # get a real barber id
curl http://localhost:8000/api/barbers/<barber_id>/services           # get a service that barber offers
curl "http://localhost:8000/api/availability?branch_id=<id>&barber_id=<barber_id>&service_id=<service_id>&date=<a-future-Mon-Sat-date>"
# pick a slot with "available": true, then:
curl -X POST http://localhost:8000/api/appointments \
  -H "Content-Type: application/json" \
  -d '{"branch_id":<id>,"barber_id":<barber_id>,"service_id":<service_id>,"start_datetime":"<date>T<slot-start>:00","customer":{"first_name":"Jane","last_name":"Doe","email":"jane@example.com","phone":"07700900123"}}'
```

If this sequence succeeds via curl but the frontend still fails on the
same inputs, the bug is in what the frontend is actually sending
(commonly: a `Z`-suffixed datetime not matching a slot, a stale
service/barber ID, or a date the availability response never showed as
open) — compare the frontend's network request payload against this
sequence directly.

---

## 7. Branch map & directions — functional requirement

Every branch has `latitude`/`longitude` from `GET /api/branches`. The
map isn't decorative — it must let a customer get real directions:

- Render an interactive map (any provider — Leaflet/OpenStreetMap needs
  no API key and is the simplest default) with a pin per branch on
  `/branches` and ideally the home page/contact section too.
- **Clicking a branch (its map pin, or its entry in a branch list) must
  open directions from the customer's current location to that branch.**
  The simplest, most reliable way to do this needs no browser geolocation
  permission at all: open a Google Maps directions URL with only the
  destination set —
  ```
  https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>
  ```
  Google Maps (web or the installed app, on both mobile and desktop)
  automatically uses the device's current location as the starting point
  when no origin is given. Open it in a new tab (`target="_blank"`) or
  as a deep link on mobile.
- A richer version (in-page distance/ETA using the browser's Geolocation
  API) is a nice enhancement, not a requirement — don't let it block
  shipping the directions link above, and always fall back to the plain
  Maps link if geolocation is denied or unavailable.
- Popup/marker info should show branch name, address, and phone.

---

## 8. Images

`Branch`, `Service`, and `Barber` all carry `image_url` (nullable —
`null` until an admin sets one; see `backend/images/README.md` for how
that's attached). Build the full URL as `` `${NEXT_PUBLIC_API_URL}${image_url}` ``.
Until real images are attached everything will be `null` — fall back to
good stock/placeholder imagery rather than a broken image or empty box,
e.g.: `image_url ? `${API_URL}${image_url}` : '/sample-images/services/fallback-haircut.jpg'`.
Never a real photo of a barber's face (section 2).

---

## 9. Pages

| Route | Purpose |
|---|---|
| `/` | home |
| `/styles` (or similar) | services, browsable by category |
| `/book` | the booking wizard (section 6) |
| `/book/confirmation` | shows `booking_reference` + assigned barber |
| `/barbers` | barber bios — no face photos |
| `/branches` | branch details **with the interactive map + directions** (section 7) |
| `/contact` | contact info + Instagram CTA |
| `/admin/login`, `/admin` | appointments, barbers, services, working hours, time-off, notifications — all through the admin endpoints in section 4 |

---

## 10. Definition of done

- [ ] Every screen in section 9 fetches real data from the API — nothing hard-coded
- [ ] Booking flow matches section 6's order exactly, including a working
      "no preference" path (booking without `barber_id`, confirmation
      shows who got assigned)
- [ ] Manually forcing a 409 (book the same slot twice) is handled per 6.5
- [ ] `/branches` map is real and interactive, with working "get
      directions from my location" per section 7
- [ ] Admin login works and protects all `/admin` routes
- [ ] Light theme only, everywhere, including `/admin`
- [ ] No photographs of barbers' faces anywhere
- [ ] Org name "CNU Barbers" used consistently, no placeholder branding
- [ ] `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_INSTAGRAM_URL` are the only
      hard-coded-looking values — everything else (branches, services,
      barbers, images) comes from the API
