"""
schemas/user.py

Pydantic schemas define the "shape" of data going in and out of the API.
They are deliberately separate from the SQLAlchemy models (models/user.py):
- Models describe the DATABASE table.
- Schemas describe the API request/response payloads.
Keeping them separate means we never accidentally expose fields like
`password_hash` in an API response.
"""

from datetime import datetime
from pydantic import BaseModel, EmailStr, ConfigDict


class UserCreate(BaseModel):
    """Payload for POST /register."""
    full_name: str
    email: EmailStr
    password: str
    
    class Config:
        json_schema_extra = {
            "example": {
                "full_name": "John Doe",
                "email": "john@example.com",
                "password": "SecurePass123!",  # bcrypt max 72 bytes
            }
        }


class UserLogin(BaseModel):
    """Payload for POST /login."""
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    """
    What we send back to the client after register/login/me.
    Notice there is NO password or password_hash field here — that's
    intentional, so credentials never leave the server.
    """
    id: int
    full_name: str
    email: EmailStr
    created_at: datetime

    # Allows Pydantic to read data directly from a SQLAlchemy model
    # instance (e.g. `UserResponse.model_validate(user_obj)`), not just dicts.
    model_config = ConfigDict(from_attributes=True)
