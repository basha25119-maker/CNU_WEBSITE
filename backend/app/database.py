"""
Small, explicit PyMySQL data-access layer.

No ORM. No SQLAlchemy. No Alembic.
Every query is parameterized. DictCursor is used everywhere so rows
come back as plain dicts, which map cleanly onto Pydantic schemas.
"""
import contextlib
from typing import Any, Iterable, Optional

import pymysql
from pymysql.cursors import DictCursor

from app.config import settings


def get_connection() -> pymysql.connections.Connection:
    """Open a new PyMySQL connection using settings from the environment."""
    return pymysql.connect(
        host=settings.DB_HOST,
        port=settings.DB_PORT,
        user=settings.DB_USER,
        password=settings.DB_PASSWORD,
        database=settings.DB_NAME,
        cursorclass=DictCursor,
        ssl={"ca": settings.DB_SSL_CA} if settings.DB_SSL_CA else None,
        autocommit=False,
        charset="utf8mb4",
    )


@contextlib.contextmanager
def get_db():
    """
    FastAPI-dependency-friendly context manager for simple, single-statement
    read operations that don't need an explicit multi-step transaction.
    Commits on success, rolls back on error, always closes.
    """
    connection = get_connection()
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def fetch_one(connection, sql: str, params: Iterable[Any] = ()) -> Optional[dict]:
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        return cursor.fetchone()


def fetch_all(connection, sql: str, params: Iterable[Any] = ()) -> list[dict]:
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        return cursor.fetchall()


def execute(connection, sql: str, params: Iterable[Any] = ()) -> int:
    """Run an INSERT/UPDATE/DELETE. Returns lastrowid (useful for INSERT)."""
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        return cursor.lastrowid
