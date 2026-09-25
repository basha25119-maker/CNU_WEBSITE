# CNU Barbers — Frontend

Next.js 16 (App Router) + TypeScript + Tailwind v4 frontend for the CNU
Barbers booking site and admin dashboard. Built against the API documented
in [`../frontend.md`](../frontend.md); see [`../README.md`](../README.md)
for the backend.

## Prerequisites

- Node.js 20+
- The backend running (see [`../README.md`](../README.md)) — this app
  fetches everything live from it, nothing is hard-coded.

## Setup

```bash
cd frontend
npm install
cp .env.local.example .env.local   # if present, otherwise create it — see below
```

`.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_INSTAGRAM_URL=https://instagram.com/your_handle_here
```

## Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build

```bash
npm run build
npm run start
```

## Structure

```
frontend/
├── src/
│   ├── app/            Routes (App Router) — public pages + /admin/*
│   ├── components/     UI, site, and booking-flow components
│   └── lib/            API client, types, shared utilities
├── public/             Images, video, logo (served statically)
└── .env.local          Not committed — API URL + Instagram link
```

## Notes

- Admin login: use the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set in the
  backend's `.env` (see `backend/seed.py`).
- The booking wizard, availability calendar, and branch maps all read live
  from the backend — no mock data anywhere.
