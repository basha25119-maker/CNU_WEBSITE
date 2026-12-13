"""
Pydantic request/response models. Kept flat and close to the DB shape —
no ORM models to mirror.
"""
from datetime import date, datetime, time, timedelta
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


# ---------------------------------------------------------------------
# Branches
# ---------------------------------------------------------------------
class BranchOut(BaseModel):
    id: int
    name: str
    address_line1: str
    address_line2: Optional[str] = None
    city: str
    postcode: str
    phone: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    image_url: Optional[str] = None
    is_active: bool


class BranchUpdate(BaseModel):
    name: Optional[str] = None
    address_line1: Optional[str] = None
    address_line2: Optional[str] = None
    city: Optional[str] = None
    postcode: Optional[str] = None
    phone: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    image_url: Optional[str] = None
    is_active: Optional[bool] = None


# ---------------------------------------------------------------------
# Services
# ---------------------------------------------------------------------
class ServiceOut(BaseModel):
    id: int
    category: str
    audience: str
    name: str
    description: Optional[str] = None
    duration_minutes: int
    price: Optional[float] = None
    price_type: str
    image_url: Optional[str] = None
    is_active: bool


class ServiceCreate(BaseModel):
    category: str
    audience: str = "ALL"
    name: str
    description: Optional[str] = None
    duration_minutes: int = Field(gt=0)
    price: Optional[float] = None
    price_type: str = "FIXED"
    image_url: Optional[str] = None


class ServiceUpdate(BaseModel):
    category: Optional[str] = None
    audience: Optional[str] = None
    name: Optional[str] = None
    description: Optional[str] = None
    duration_minutes: Optional[int] = Field(default=None, gt=0)
    price: Optional[float] = None
    price_type: Optional[str] = None
    image_url: Optional[str] = None
    is_active: Optional[bool] = None


# ---------------------------------------------------------------------
# Barbers
# ---------------------------------------------------------------------
class BarberOut(BaseModel):
    id: int
    branch_id: int
    first_name: str
    last_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    bio: Optional[str] = None
    image_url: Optional[str] = None
    is_active: bool


class BarberCreate(BaseModel):
    branch_id: int
    first_name: str
    last_name: str
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    bio: Optional[str] = None
    image_url: Optional[str] = None
    service_ids: list[int] = Field(default_factory=list)


class BarberUpdate(BaseModel):
    branch_id: Optional[int] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    bio: Optional[str] = None
    image_url: Optional[str] = None
    is_active: Optional[bool] = None
    service_ids: Optional[list[int]] = None



# ---------------------------------------------------------------------
# Working hours
# ---------------------------------------------------------------------
class WorkingHourEntry(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    is_available: bool = True

    @field_validator("start_time", "end_time", mode="before")
    @classmethod
    def from_database_time(cls, value):
        # PyMySQL returns TIME columns as timedelta.
        if isinstance(value, timedelta):
            return (datetime.min + value).time()
        return value


class WorkingHoursUpdate(BaseModel):
    hours: list[WorkingHourEntry]


class WorkingHourOut(WorkingHourEntry):
    id: int
    barber_id: int


# ---------------------------------------------------------------------
# Time off
# ---------------------------------------------------------------------
class TimeOffCreate(BaseModel):
    start_datetime: datetime
    end_datetime: datetime
    reason: Optional[str] = None


class TimeOffOut(BaseModel):
    id: int
    barber_id: int
    start_datetime: datetime
    end_datetime: datetime
    reason: Optional[str] = None
    affected_appointment_ids: list[int] = Field(default_factory=list)


# ---------------------------------------------------------------------
# Availability
# ---------------------------------------------------------------------
class AvailabilitySlot(BaseModel):
    start: str
    end: str
    available: bool


class AvailabilityOut(BaseModel):
    date: date
    barber_id: Optional[int] = None  # None = "no preference" — aggregated across every qualified barber
    service_id: int
    duration_minutes: int
    slots: list[AvailabilitySlot]


# ---------------------------------------------------------------------
# Appointments / booking
# ---------------------------------------------------------------------
class CustomerIn(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    phone: str


class AppointmentCreate(BaseModel):
    branch_id: int
    # None = "no preference" — the backend auto-assigns any active barber
    # at the branch who offers the service and is free at the requested time.
    barber_id: Optional[int] = None
    # Send service_ids for one or several services; service_id still works for one.
    service_id: Optional[int] = None
    service_ids: list[int] = Field(default_factory=list)
    start_datetime: datetime
    customer: CustomerIn
    customer_notes: Optional[str] = None

    @model_validator(mode="after")
    def collect_services(self):
        ids = list(dict.fromkeys(self.service_ids or ([self.service_id] if self.service_id else [])))
        if not 1 <= len(ids) <= 5:
            raise ValueError("Choose between 1 and 5 services.")
        self.service_ids, self.service_id = ids, ids[0]
        return self


class AppointmentOut(BaseModel):
    id: int
    booking_reference: str
    customer_id: int
    barber_id: int
    service_id: int
    service_ids: list[int] = Field(default_factory=list)
    branch_id: int
    start_datetime: datetime
    end_datetime: datetime
    status: str
    customer_notes: Optional[str] = None
    created_at: datetime


class AppointmentStatusUpdate(BaseModel):
    status: str
    notes: Optional[str] = None


# ---------------------------------------------------------------------
# Admin auth
# ---------------------------------------------------------------------
class AdminLogin(BaseModel):
    email: EmailStr
    password: str


class AdminCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=10, max_length=72)


class AdminUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    # Omit to keep the current password.
    password: Optional[str] = Field(default=None, min_length=10, max_length=72)


class AdminOut(BaseModel):
    id: int
    name: str
    email: str


class AdminLoginOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    admin: dict


# ---------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------
class NotificationOut(BaseModel):
    id: int
    appointment_id: Optional[int] = None
    customer_id: Optional[int] = None
    type: str
    channel: str
    recipient: str
    subject: Optional[str] = None
    message: str
    status: str
    sent_at: Optional[datetime] = None
    created_at: datetime
