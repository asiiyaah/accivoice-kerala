from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Role = Literal["REPORTER", "POLICE", "HOSPITAL", "ADMIN", "DISTRICT_ADMIN"]


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: Role
    hospital_id: int | None = None
    hospital_name: str | None = None
    # DISTRICT_ADMIN: the district they manage. None for state-wide roles.
    district: str | None = None
    is_active: bool = True


class ProfileBootstrapRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=128)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Name cannot be blank")
        return name
