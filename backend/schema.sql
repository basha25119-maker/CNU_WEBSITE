-- =====================================================================
-- Barber Shop Booking System — MySQL 8 schema
-- Direct PyMySQL access. No ORM, no migrations tool required.
-- Run this once against an empty database:
--   mysql -h HOST -P PORT -u USER -p DBNAME < schema.sql
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- branches
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS branches (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150)   NOT NULL,
    address_line1   VARCHAR(200)   NOT NULL,
    address_line2   VARCHAR(200)   NULL,
    city            VARCHAR(100)   NOT NULL,
    postcode        VARCHAR(20)    NOT NULL,
    phone           VARCHAR(30)    NULL,
    latitude        DECIMAL(10,7)  NULL,
    longitude       DECIMAL(10,7)  NULL,
    image_url       VARCHAR(255)   NULL,   -- e.g. /images/branches/central-london.jpg (served from backend/images/)
    is_active       TINYINT(1)     NOT NULL DEFAULT 1,
    created_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- customers  (no account/password — email is NOT unique)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    first_name      VARCHAR(100)   NOT NULL,
    last_name       VARCHAR(100)   NOT NULL,
    email           VARCHAR(150)   NOT NULL,
    phone           VARCHAR(30)    NOT NULL,
    created_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_customers_email (email),
    INDEX idx_customers_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- barbers
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS barbers (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    branch_id       INT            NOT NULL,
    first_name      VARCHAR(100)   NOT NULL,
    last_name       VARCHAR(100)   NOT NULL,
    email           VARCHAR(150)   NULL,
    phone           VARCHAR(30)    NULL,
    bio             TEXT           NULL,
    image_url       VARCHAR(255)   NULL,   -- e.g. /images/barbers/generic-avatar-1.jpg — never a real photo of the barber's face
    is_active       TINYINT(1)     NOT NULL DEFAULT 1,
    created_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_barbers_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
    INDEX idx_barbers_branch (branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- services
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
    id                  INT AUTO_INCREMENT PRIMARY KEY,
    category            VARCHAR(30)    NOT NULL,
    audience            VARCHAR(10)    NOT NULL DEFAULT 'ALL',
    name                VARCHAR(150)   NOT NULL,
    description         TEXT           NULL,
    duration_minutes    INT            NOT NULL,
    price               DECIMAL(8,2)   NULL,
    price_type          VARCHAR(20)    NOT NULL DEFAULT 'FIXED',
    image_url           VARCHAR(255)   NULL,   -- e.g. /images/services/skin-fade.jpg (served from backend/images/)
    is_active           TINYINT(1)     NOT NULL DEFAULT 1,
    created_at          TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_services_duration_positive CHECK (duration_minutes > 0),
    CONSTRAINT chk_services_price_type CHECK (price_type IN ('FIXED', 'ASK_IN_SHOP'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- barber_services (many-to-many)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS barber_services (
    barber_id   INT NOT NULL,
    service_id  INT NOT NULL,
    PRIMARY KEY (barber_id, service_id),
    CONSTRAINT fk_bs_barber  FOREIGN KEY (barber_id)  REFERENCES barbers(id)  ON DELETE CASCADE,
    CONSTRAINT fk_bs_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- barber_working_hours (one interval per weekday per barber)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS barber_working_hours (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    barber_id       INT         NOT NULL,
    day_of_week     TINYINT     NOT NULL,   -- 0=Sunday ... 6=Saturday
    start_time      TIME        NOT NULL,
    end_time        TIME        NOT NULL,
    is_available    TINYINT(1)  NOT NULL DEFAULT 1,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_bwh_barber FOREIGN KEY (barber_id) REFERENCES barbers(id) ON DELETE CASCADE,
    CONSTRAINT chk_bwh_day CHECK (day_of_week BETWEEN 0 AND 6),
    CONSTRAINT chk_bwh_time_order CHECK (end_time > start_time),
    UNIQUE KEY uq_barber_day (barber_id, day_of_week)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- barber_time_off
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS barber_time_off (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    barber_id       INT         NOT NULL,
    start_datetime  DATETIME    NOT NULL,
    end_datetime    DATETIME    NOT NULL,
    reason          VARCHAR(255) NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_bto_barber FOREIGN KEY (barber_id) REFERENCES barbers(id) ON DELETE CASCADE,
    CONSTRAINT chk_bto_time_order CHECK (end_datetime > start_datetime),
    INDEX idx_bto_barber_range (barber_id, start_datetime, end_datetime)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- appointments
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
    id                  INT AUTO_INCREMENT PRIMARY KEY,
    booking_reference   VARCHAR(30)  NOT NULL,
    customer_id         INT          NOT NULL,
    barber_id           INT          NOT NULL,
    service_id          INT          NOT NULL,
    branch_id           INT          NOT NULL,
    start_datetime      DATETIME     NOT NULL,
    end_datetime        DATETIME     NOT NULL,
    status              VARCHAR(20)  NOT NULL DEFAULT 'BOOKED',
    customer_notes      TEXT         NULL,
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_appointments_booking_reference UNIQUE (booking_reference),
    CONSTRAINT fk_appt_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
    CONSTRAINT fk_appt_barber   FOREIGN KEY (barber_id)   REFERENCES barbers(id),
    CONSTRAINT fk_appt_service  FOREIGN KEY (service_id)  REFERENCES services(id),
    CONSTRAINT fk_appt_branch   FOREIGN KEY (branch_id)   REFERENCES branches(id),
    CONSTRAINT chk_appt_time_order CHECK (end_datetime > start_datetime),
    CONSTRAINT chk_appt_status CHECK (status IN ('BOOKED','CONFIRMED','COMPLETED','CANCELLED','NO_SHOW')),
    INDEX idx_appt_barber_time (barber_id, start_datetime, end_datetime, status),
    INDEX idx_appt_branch_time (branch_id, start_datetime),
    INDEX idx_appt_customer (customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- appointment_status_history
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointment_status_history (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    appointment_id  INT         NOT NULL,
    old_status      VARCHAR(20) NULL,
    new_status      VARCHAR(20) NOT NULL,
    changed_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes           VARCHAR(255) NULL,
    CONSTRAINT fk_ash_appointment FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
    INDEX idx_ash_appointment (appointment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    appointment_id  INT          NULL,
    customer_id     INT          NULL,
    type            VARCHAR(30)  NOT NULL,
    channel         VARCHAR(10)  NOT NULL DEFAULT 'EMAIL',
    recipient       VARCHAR(150) NOT NULL,
    subject         VARCHAR(150) NULL,
    message         TEXT         NOT NULL,
    status          VARCHAR(10)  NOT NULL DEFAULT 'PENDING',
    sent_at         TIMESTAMP    NULL,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_appointment FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL,
    CONSTRAINT fk_notif_customer    FOREIGN KEY (customer_id)    REFERENCES customers(id)    ON DELETE SET NULL,
    CONSTRAINT chk_notif_channel CHECK (channel IN ('EMAIL','SMS')),
    CONSTRAINT chk_notif_status  CHECK (status IN ('PENDING','SENT','FAILED')),
    INDEX idx_notif_appointment (appointment_id),
    INDEX idx_notif_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- admin_user (exactly ONE row in V1)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_user (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(100)  NOT NULL,
    email           VARCHAR(150)  NOT NULL,
    password_hash   VARCHAR(255)  NOT NULL,
    is_active       TINYINT(1)    NOT NULL DEFAULT 1,
    created_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_admin_user_email UNIQUE (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- appointment_services (every service in a booking, in order)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointment_services (
    appointment_id  INT NOT NULL,
    service_id      INT NOT NULL,
    position        INT NOT NULL DEFAULT 0,
    PRIMARY KEY (appointment_id, service_id),
    CONSTRAINT fk_as_appointment FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
    CONSTRAINT fk_as_service     FOREIGN KEY (service_id)     REFERENCES services(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
