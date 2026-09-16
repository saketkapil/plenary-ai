"""
models/user.py

Defines the `User` table using SQLAlchemy's ORM.
Every registered user is one row here. Passwords are NEVER stored in plain
text — only `password_hash` (produced by utils/security.py) is saved.
"""

from sqlalchemy import Column, Integer, String, DateTime, Boolean, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    is_admin = Column(Boolean, nullable=False, default=False, server_default="false")  # Phase 5
    role = Column(String(20), nullable=False, default="user", server_default="user")   # Phase 6: Admin Panel
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # One user can upload many meetings.
    # `back_populates` keeps both sides (User.meetings <-> Meeting.owner) in sync.
    meetings = relationship(
        "Meeting", back_populates="owner", cascade="all, delete-orphan"
    )
