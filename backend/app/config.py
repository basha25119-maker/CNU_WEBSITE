"""
Central configuration loaded from environment variables (.env).
No SQLAlchemy, no Alembic — plain env-driven settings only.
"""
import os
from typing import Optional
from dotenv import load_dotenv

load_dotenv()


class Settings:
    APP_ENV: str = os.getenv("APP_ENV", "development")

    DB_HOST: str = os.getenv("DB_HOST", "localhost")
    DB_PORT: int = int(os.getenv("DB_PORT", "16228"))
    DB_USER: str = os.getenv("DB_USER", "root")
    DB_PASSWORD: str = os.getenv("DB_PASSWORD", "")
    DB_NAME: str = os.getenv("DB_NAME", "barber_shop")
    DB_SSL_CA: Optional[str] = os.getenv("DB_SSL_CA") or None

    SECRET_KEY: str = os.getenv("SECRET_KEY", "CHANGE_ME")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "480"))
    JWT_ALGORITHM: str = "HS256"

    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3000")

    ADMIN_NAME: str = os.getenv("ADMIN_NAME", "Shop Admin")
    ADMIN_EMAIL: str = os.getenv("ADMIN_EMAIL", "admin@example.com")
    ADMIN_PASSWORD: str = os.getenv("ADMIN_PASSWORD", "")

    # Gets an email for every new booking; leave blank to disable.
    # Public address of this API, used for the buttons in the owner's email.
    API_PUBLIC_URL: str = os.getenv("API_PUBLIC_URL", "http://localhost:8000").rstrip("/")
    OWNER_NOTIFICATION_EMAIL: str = os.getenv("OWNER_NOTIFICATION_EMAIL", "").strip()


settings = Settings()
