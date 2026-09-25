# Static images

Local filesystem storage — no cloud, no upload endpoint. Drop image files
into the matching subfolder here, then set the corresponding record's
`image_url` (via the admin API) to the path it's served at.

```
images/
├── branches/    e.g. images/branches/central-london.jpg
├── services/    e.g. images/services/skin-fade.jpg
└── barbers/     e.g. images/barbers/generic-avatar-1.jpg
                 (never a real photo of the barber's face — see frontend.md 8.4)
```

## How it's served

`app/main.py` mounts this whole folder at `/images`, so a file at
`images/branches/central-london.jpg` is reachable at:

```
http://localhost:8000/images/branches/central-london.jpg
```

## How to attach an image to a record

1. Put the file in the right subfolder above (jpg/png/webp — keep them
   reasonably compressed; this is served as-is, with no resizing).
2. Set `image_url` on that record via the admin API, as the path under
   `/images` (not the full URL — the frontend prefixes it with
   `NEXT_PUBLIC_API_URL` itself):

```bash
curl -X PATCH http://localhost:8000/api/admin/branches/1 \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"image_url": "/images/branches/central-london.jpg"}'

curl -X PATCH http://localhost:8000/api/admin/services/1 \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"image_url": "/images/services/skin-fade.jpg"}'

curl -X PATCH http://localhost:8000/api/admin/barbers/1 \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"image_url": "/images/barbers/generic-avatar-1.jpg"}'
```

3. `GET /api/branches`, `/api/services`, `/api/barbers` will now include
   that `image_url` in their response — `null` until it's set.

## Restart note

`app/main.py` creates this `images/` directory automatically on startup
if it's missing, so a fresh clone works out of the box even with no
images added yet — every `image_url` just stays `null` until you add some.
