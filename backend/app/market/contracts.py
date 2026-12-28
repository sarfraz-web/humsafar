from datetime import UTC, date, datetime, timedelta, timezone
from typing import Annotated, Literal, Self

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    field_validator,
    model_validator,
)

IST = timezone(timedelta(hours=5, minutes=30))
CITIES = {
    "pune": ("Pune", "Maharashtra"),
    "mumbai": ("Mumbai", "Maharashtra"),
    "bengaluru": ("Bengaluru", "Karnataka"),
    "mysuru": ("Mysuru", "Karnataka"),
    "delhi": ("Delhi", "Delhi NCR"),
    "jaipur": ("Jaipur", "Rajasthan"),
}
MEETING_POINTS = {
    "pune": "Swargate bus stand",
    "mumbai": "Dadar TT Circle",
    "bengaluru": "Silk Board junction",
    "mysuru": "Suburban bus stand",
    "delhi": "Dhaula Kuan metro station",
    "jaipur": "Sindhi Camp bus stand",
}


City = Annotated[
    str, Field(pattern=r"^(pune|mumbai|bengaluru|mysuru|delhi|jaipur|in-[1-9][0-9]{0,9})$")
]
Label = Annotated[str, Field(min_length=1, max_length=80)]


def now():
    return datetime.now(UTC)


def city(key, db=None):
    if key not in CITIES:
        from app.market.accounts import Problem

        row = db("SELECT * FROM city_cache WHERE id=:id", id=key).fetchone() if db else None
        if not row:
            raise Problem(422, "Choose an Indian city from the search results.")
        return dict(row)
    name, region = CITIES[key]
    return {"id": key, "name": name, "region": region}


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: SecretStr = Field(min_length=8, max_length=128)


class Register(Login):
    invitation: SecretStr | None = Field(default=None, max_length=100)
    display_name: str = Field(min_length=1, max_length=60, pattern=r"\S")


class Search(Input):
    origin_city_id: City | None = None
    destination_city_id: City | None = None
    departure_date: date | None = None
    passengers: int = Field(default=1, ge=1, le=4)
    sort: Literal["departure", "price"] = "departure"
    max_price: int | None = Field(default=None, ge=100, le=1000000)
    after_hour: int | None = Field(default=None, ge=0, le=23)
    via_city_id: City | None = None
    cursor: int = Field(default=0, ge=0, le=1000000)

    @model_validator(mode="after")
    def route(self) -> Self:
        today = now().astimezone(IST).date()
        if self.departure_date and not today <= self.departure_date <= today + timedelta(days=30):
            raise ValueError("Choose a date in the next 30 days")
        if self.origin_city_id and self.origin_city_id == self.destination_city_id:
            raise ValueError("Choose distinct cities")
        return self


class Stop(Input):
    city_id: City
    meeting_point: Label
    timestamp: AwareDatetime

    @field_validator("timestamp", mode="before")
    @classmethod
    def iso(cls, value):
        if not isinstance(value, str) or "T" not in value:
            raise ValueError("Expected RFC 3339")
        return value


class Offer(Input):
    approval: bool = False
    verified_only: bool = False
    preferences: list[Literal["smoke-free", "quiet", "music", "pets", "small bags"]] = Field(
        default_factory=list, max_length=5
    )
    repeat_weeks: int = Field(default=0, ge=0, le=4, strict=True)
    via: list[Stop] = Field(default_factory=list, max_length=3)
    origin: Stop
    destination: Stop
    model: Label
    color: Label
    luggage: Label
    note: str = Field(default="", max_length=300)
    total_seats: int = Field(strict=True, ge=1, le=4)
    price_minor: int = Field(strict=True, ge=100, le=1000000)

    @model_validator(mode="after")
    def route(self) -> Self:
        stops = [self.origin, *self.via, self.destination]
        if len({s.city_id for s in stops}) != len(stops) or any(
            a.timestamp >= b.timestamp for a, b in zip(stops, stops[1:], strict=False)
        ):
            raise ValueError("Use distinct cities in chronological order")
        start = self.origin.timestamp
        if (
            self.origin.city_id == self.destination.city_id
            or not now() < start <= now() + timedelta(days=30)
            or not start < self.destination.timestamp <= start + timedelta(days=2)
        ):
            raise ValueError("Invalid itinerary")
        return self


class Cancellation(Input):
    expected_fee: int | None = Field(default=None, strict=True, ge=0, le=4000000)


class Reservation(Input):
    promo: str = Field(default="", pattern="^[a-zA-Z0-9]{0,12}$")
    expected_price: int | None = Field(default=None, ge=1, le=1000000, strict=True)
    numbers: list[Annotated[int, Field(strict=True, ge=1, le=4)]] = Field(
        default_factory=list, max_length=4
    )
    first_leg: int = Field(default=0, ge=0, le=3, strict=True)
    last_leg: int | None = Field(default=None, ge=1, le=4, strict=True)
    seats: int = Field(strict=True, ge=1, le=4)
