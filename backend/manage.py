"""
Admin and data commands.

    python manage.py create-admin              add an admin, or reset a password
    python manage.py setup-services [--apply]  45/35 minute slots, every barber offers every service
    python manage.py remove-sample-data [--apply]
    python manage.py set-shop-hours [--apply]    give every active barber the shop's opening hours

Without --apply the last two only show what they would change.
"""
import argparse
import getpass
import json
import os
from datetime import datetime

from app.booking import SHOP_HOURS
from app.config import settings
from app.database import execute, fetch_all, fetch_one, get_connection
from app.security import hash_password

LONG_SERVICE = "The Full Groom"
LONG_MINUTES = 45
STANDARD_MINUTES = 35

# Child tables first, so foreign keys are respected.
BOOKING_TABLES = [
    "appointment_status_history",
    "notifications",
    "appointment_services",
    "appointments",
    "customers",
    "barber_time_off",
]
BACKUP_TABLES = BOOKING_TABLES + [
    "barber_services",
    "barber_working_hours",
    "barbers",
    "services",
    "branches",
]


def create_admin(conn) -> None:
    email = input("Admin email: ").strip().lower()
    name = input("Admin name: ").strip()
    password = getpass.getpass("Password (not shown as you type): ")
    if "@" not in email or not name:
        raise SystemExit("A name and a valid email are required.")
    if len(password) < 10:
        raise SystemExit("Use at least 10 characters.")
    if password != getpass.getpass("Repeat password: "):
        raise SystemExit("Passwords do not match.")

    existing = fetch_one(conn, "SELECT id FROM admin_user WHERE email = %s", (email,))
    if existing:
        execute(conn, "UPDATE admin_user SET name = %s, password_hash = %s, is_active = 1 WHERE id = %s",
                (name, hash_password(password), existing["id"]))
        print(f"Updated admin {email}.")
    else:
        execute(conn, "INSERT INTO admin_user (name, email, password_hash, is_active) VALUES (%s, %s, %s, 1)",
                (name, email, hash_password(password)))
        print(f"Created admin {email}.")
    conn.commit()


def setup_services(conn, apply: bool) -> None:
    services = fetch_all(conn, "SELECT id, name, duration_minutes FROM services WHERE is_active = 1 ORDER BY name")
    for service in services:
        minutes = LONG_MINUTES if service["name"] == LONG_SERVICE else STANDARD_MINUTES
        print(f"  {service['name']}: {service['duration_minutes']} -> {minutes} min")
        execute(conn, "UPDATE services SET duration_minutes = %s WHERE id = %s", (minutes, service["id"]))

    added = execute_count(
        conn,
        """INSERT IGNORE INTO barber_services (barber_id, service_id)
           SELECT b.id, s.id FROM barbers b CROSS JOIN services s
           WHERE b.is_active = 1 AND s.is_active = 1""",
    )
    print(f"  barber/service links to add: {added}")
    finish(conn, apply)


def set_shop_hours(conn, apply: bool) -> None:
    barbers = fetch_all(conn, "SELECT id FROM barbers WHERE is_active = 1")
    for barber in barbers:
        for day, start, end in SHOP_HOURS:
            execute(
                conn,
                """INSERT INTO barber_working_hours (barber_id, day_of_week, start_time, end_time, is_available)
                   VALUES (%s, %s, %s, %s, 1)
                   ON DUPLICATE KEY UPDATE start_time = VALUES(start_time), end_time = VALUES(end_time), is_available = 1""",
                (barber["id"], day, start, end),
            )
    print(f"  {len(barbers)} barbers: Mon-Sat 10:00-21:00, Sunday 10:00-20:00")
    finish(conn, apply)


def remove_sample_data(conn, apply: bool) -> None:
    print("Will permanently delete ALL of these:")
    for table in BOOKING_TABLES:
        print(f"  {table}: {fetch_one(conn, f'SELECT COUNT(*) AS n FROM {table}')['n']} rows")
    for table, column in (("barbers", "CONCAT(first_name, ' ', last_name)"), ("services", "name"), ("branches", "name")):
        rows = fetch_all(conn, f"SELECT {column} AS label FROM {table} WHERE is_active = 0")
        print(f"  inactive {table}: {', '.join(r['label'] for r in rows) or 'none'}")
    print("Kept: admin accounts, and every active branch, service and barber.")

    if apply:
        if input(f"Type the database name ({settings.DB_NAME}) to confirm: ").strip() != settings.DB_NAME:
            raise SystemExit("Not confirmed. Nothing changed.")
        backup(conn)

    for table in BOOKING_TABLES:
        execute(conn, f"DELETE FROM {table}")
    # Barbers before the branches they belong to.
    for table in ("barbers", "services", "branches"):
        execute(conn, f"DELETE FROM {table} WHERE is_active = 0")
    finish(conn, apply)


def backup(conn) -> None:
    os.makedirs("backups", exist_ok=True)
    path = os.path.join("backups", f"backup-{datetime.now():%Y%m%d-%H%M%S}.json")
    data = {table: fetch_all(conn, f"SELECT * FROM {table}") for table in BACKUP_TABLES}
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(data, handle, default=str, indent=1)
    print(f"Backup written to {path}")


def execute_count(conn, sql: str) -> int:
    with conn.cursor() as cursor:
        return cursor.execute(sql)


def finish(conn, apply: bool) -> None:
    if apply:
        conn.commit()
        print("Done.")
    else:
        conn.rollback()
        print("Preview only, nothing changed. Add --apply to make these changes.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["create-admin", "setup-services", "remove-sample-data", "set-shop-hours"])
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    print(f"Database: {settings.DB_NAME}")
    conn = get_connection()
    try:
        conn.begin()
        if args.command == "create-admin":
            create_admin(conn)
        elif args.command == "setup-services":
            setup_services(conn, args.apply)
        elif args.command == "set-shop-hours":
            set_shop_hours(conn, args.apply)
        else:
            remove_sample_data(conn, args.apply)
    finally:
        # Closing without a commit discards anything left uncommitted.
        conn.close()


if __name__ == "__main__":
    main()
