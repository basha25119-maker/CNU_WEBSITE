"""
FastAPI application entrypoint.

Run with:
    uvicorn app.main:app --reload
"""
import os

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.owner_actions import router as owner_router
from app.routers import admin, public

app = FastAPI(
    title="Barber Shop Booking API",
    description="FastAPI + PyMySQL backend for the barber shop booking system.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static images (branch/service/barber photos) served directly from the
# filesystem — see backend/images/README.md. No cloud storage, no upload
# endpoint: files are placed here manually and referenced by the
# `image_url` column on branches/services/barbers (e.g. "/images/branches/central-london.jpg").
IMAGES_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "images")
os.makedirs(IMAGES_DIR, exist_ok=True)
app.mount("/images", StaticFiles(directory=IMAGES_DIR), name="images")


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """
    Normalizes every error response to:
    { "error": { "code": "...", "message": "..." } }
    Raw MySQL/Python errors are never exposed to the client.
    """
    if isinstance(exc.detail, dict) and "error" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": "HTTP_ERROR", "message": str(exc.detail)}},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "INTERNAL_ERROR", "message": "An unexpected error occurred."}},
    )


app.include_router(owner_router)
app.include_router(public.router)
app.include_router(admin.router)


@app.get("/")
def root():
    return {"service": "barber-shop-booking-api", "docs": "/docs"}
