"""
models/user.py

Defines the `User` table using SQLAlchemy's ORM.
Every registered user is one row here. Passwords are NEVER stored in plain
text — only `password_hash` (produced by utils/security.py) is saved.

OAuth users (Google / GitHub) may have no password_hash (it is NULL).
Email/password users must verify their e-mail before accessing protected
features; `email_verified` tracks that state.
"""

from sqlalchemy import Column, Integer, String, DateTime, Boolean, func
from sqlalchemy.orm import relationship

from backend.database.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)

    # NULL for OAuth-only accounts (they have no local password).
    password_hash = Column(String(255), nullable=True)

    is_admin = Column(Boolean, nullable=False, default=False, server_default="false")  # Phase 5
    role = Column(String(20), nullable=False, default="user", server_default="user")   # Phase 6: Admin Panel
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # ── OAuth Provider fields ──────────────────────────────────────────────
    # "google" | "github" | None (email/password users)
    oauth_provider = Column(String(32), nullable=True)
    # Opaque ID returned by the provider (e.g. Google sub, GitHub id)
    oauth_provider_id = Column(String(128), nullable=True, index=True)

    # ── Email verification ─────────────────────────────────────────────────
    # OAuth-linked accounts are pre-verified by the provider.
    # Email/password accounts start unverified and must click the link.
    email_verified = Column(Boolean, nullable=False, default=False, server_default="false")
    verification_token = Column(String(128), nullable=True, unique=True, index=True)
    verification_token_expires_at = Column(DateTime(timezone=True), nullable=True)

    # ── Relationships ──────────────────────────────────────────────────────
    # One user can upload many meetings.
    # `back_populates` keeps both sides (User.meetings <-> Meeting.owner) in sync.
    meetings = relationship(
        "Meeting", back_populates="owner", cascade="all, delete-orphan"
    )

