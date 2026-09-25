"""
Seed development data:
- 2 branches
- 8 barbers (4 per branch)
- Several services across all categories
- Barber <-> service assignments
- Working hours (Mon-Sat, one barber has a day off midweek for variety)
- Exactly ONE admin (from ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD in .env)
- A couple of sample appointments so /api/admin/appointments has data to show

Run after schema.sql:
    python seed.py
"""
import sys
from datetime import datetime, timedelta

from app.config import settings
from app.database import execute, fetch_one, get_connection
from app.security import hash_password

# day_of_week: 0=Sunday ... 6=Saturday
WEEKDAY_HOURS = [(1, "09:00", "18:00"), (2, "09:00", "18:00"), (3, "09:00", "18:00"),
                  (4, "09:00", "18:00"), (5, "09:00", "18:00"), (6, "09:00", "17:00")]  # Mon-Sat, closed Sunday


def main():
    conn = get_connection()
    try:
        conn.begin()

        # ---- branches ----------------------------------------------------
        branch_ids = []
        for name, addr1, city, postcode, phone, latitude, longitude in [
            ("CNU Barbers - Ilford", "124 Woodlands Rd", "Ilford", "IG1 1JP", "020 3488 0001", 51.5577, 0.0768),
            ("CNU Barbers - Barking", "52 Longbridge Rd", "London", "IG11 8RT", "020 3488 0002", 51.5405, 0.0831),
        ]:
            branch_id = execute(
                conn,
                """INSERT INTO branches (name, address_line1, city, postcode, phone, latitude, longitude, is_active)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, 1)""",
                (name, addr1, city, postcode, phone, latitude, longitude),
            )
            branch_ids.append(branch_id)

        # ---- services -------------------------------------------------
        services = [
            ("HAIRCUT", "MEN", "Classic Haircut", "Precision cut, wash and style.", 30, 25.00, "FIXED"),
            ("HAIRCUT", "MEN", "Skin Fade", "Modern fade with clean lines.", 40, 30.00, "FIXED"),
            ("BEARD_SHAVE", "MEN", "Hot Towel Shave", "Traditional straight-razor hot towel shave.", 30, 22.00, "FIXED"),
            ("BEARD_SHAVE", "MEN", "Beard Trim & Shape", "Beard shaping with detail edging.", 20, 15.00, "FIXED"),
            ("COLOUR", "MEN", "Grey Blending Colour", "Subtle grey blending colour treatment.", 45, None, "ASK_IN_SHOP"),
            ("FACIAL", "MEN", "Express Facial", "Cleanse, exfoliate and hydrate.", 30, 28.00, "FIXED"),
            ("KIDS", "KIDS", "Kids Haircut (Under 12)", "Gentle haircut for younger clients.", 20, 15.00, "FIXED"),
            ("MASSAGE", "ALL", "Scalp Massage Add-on", "Relaxing scalp massage.", 15, 12.00, "FIXED"),
            ("OAP", "OAP", "Senior's Haircut", "Discounted haircut for senior citizens.", 30, 18.00, "FIXED"),
            ("OUTDOOR", "ALL", "Mobile Barber Visit", "Barber travels to a location of your choice.", 60, None, "ASK_IN_SHOP"),
            ("SPECIAL_PACKAGE", "MEN", "The Full Groom", "Haircut, hot towel shave and facial.", 75, 60.00, "FIXED"),
        ]
        service_ids = []
        for category, audience, name, description, duration, price, price_type in services:
            service_id = execute(
                conn,
                """INSERT INTO services (category, audience, name, description, duration_minutes, price, price_type)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                (category, audience, name, description, duration, price, price_type),
            )
            service_ids.append(service_id)

        # ---- barbers (4 per branch = 8 total) ------------------------
        barber_names = [
            ("Marcus", "Reid"), ("Elena", "Novak"), ("Tariq", "Hussain"), ("Josh", "Bailey"),
            ("Priya", "Kapoor"), ("Callum", "Ward"), ("Sofia", "Rossi"), ("Daniel", "Osei"),
        ]
        barber_ids = []
        for index, (first_name, last_name) in enumerate(barber_names):
            branch_id = branch_ids[0] if index < 4 else branch_ids[1]
            barber_id = execute(
                conn,
                """INSERT INTO barbers (branch_id, first_name, last_name, email, phone, bio, is_active)
                   VALUES (%s, %s, %s, %s, %s, %s, 1)""",
                (branch_id, first_name, last_name, f"{first_name.lower()}.{last_name.lower()}@cnubarbers.co.uk",
                 "020 7946 0000", f"{first_name} has been barbering for years and specialises in modern and classic cuts."),
            )
            barber_ids.append(barber_id)

            # Each barber offers a rotating subset of services (at least haircut + beard + one extra)
            offered = {service_ids[0], service_ids[2], service_ids[index % len(service_ids)], service_ids[(index + 3) % len(service_ids)]}
            for service_id in offered:
                execute(conn, "INSERT INTO barber_services (barber_id, service_id) VALUES (%s, %s)", (barber_id, service_id))

            # Working hours: Mon-Sat 09:00-18:00 (Sat 17:00), closed Sunday
            for day_of_week, start_time, end_time in WEEKDAY_HOURS:
                execute(
                    conn,
                    """INSERT INTO barber_working_hours (barber_id, day_of_week, start_time, end_time, is_available)
                       VALUES (%s, %s, %s, %s, 1)""",
                    (barber_id, day_of_week, start_time, end_time),
                )

        # ---- exactly one admin -----------------------------------------
        existing_admin = fetch_one(conn, "SELECT id FROM admin_user LIMIT 1")
        if not existing_admin:
            if not settings.ADMIN_PASSWORD:
                print("ERROR: ADMIN_PASSWORD is not set in .env — cannot seed the admin account.", file=sys.stderr)
                conn.rollback()
                sys.exit(1)
            execute(
                conn,
                """INSERT INTO admin_user (name, email, password_hash, is_active)
                   VALUES (%s, %s, %s, 1)""",
                (settings.ADMIN_NAME, settings.ADMIN_EMAIL, hash_password(settings.ADMIN_PASSWORD)),
            )
            print(f"Seeded admin user: {settings.ADMIN_EMAIL}")
        else:
            print("Admin user already exists — skipping (V1 allows exactly one).")

        # ---- one optional sample appointment ---------------------------
        customer_id = execute(
            conn,
            "INSERT INTO customers (first_name, last_name, email, phone) VALUES (%s, %s, %s, %s)",
            ("Sample", "Customer", "sample.customer@example.com", "07700 900123"),
        )
        tomorrow = datetime.now() + timedelta(days=1)
        start_dt = tomorrow.replace(hour=11, minute=0, second=0, microsecond=0)
        end_dt = start_dt + timedelta(minutes=30)
        execute(
            conn,
            """INSERT INTO appointments
               (booking_reference, customer_id, barber_id, service_id, branch_id, start_datetime, end_datetime, status)
               VALUES (%s, %s, %s, %s, %s, %s, %s, 'BOOKED')""",
            (f"CNU-{datetime.now().year}-SEED01", customer_id, barber_ids[0], service_ids[0], branch_ids[0], start_dt, end_dt),
        )

        conn.commit()
        print("Seed complete: 2 branches, 8 barbers, {} services, 1 admin, 1 sample appointment.".format(len(service_ids)))

    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()
