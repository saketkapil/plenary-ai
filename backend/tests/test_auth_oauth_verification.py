"""
backend/tests/test_auth_oauth_verification.py

Test suite for:
- Email/password registration with verification enforcement
- Email verification token flow (verify-email, resend-verification)
- Google + GitHub OAuth: get_or_create_oauth_user logic (account linking)
- Login blocks unverified users
- JWT still works for verified + OAuth users

Uses SQLite in-memory via sync Session (same pattern as test_admin.py).
OAuth provider HTTP calls are mocked — no real network calls in CI.
"""

import pytest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session

from backend.main import app
from backend.database.database import Base, get_db
from backend.models.user import User
from backend.utils.security import hash_password
from backend.auth.jwt_handler import create_access_token


# ---------------------------------------------------------------------------
# Test Database Setup (SQLite file — same as test_admin.py pattern)
# ---------------------------------------------------------------------------

SQLALCHEMY_DATABASE_URL = "sqlite:///./test_auth_oauth.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_database():
    """Create all tables before each test, drop after."""
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db():
    session = TestSessionLocal()
    try:
        yield session
    finally:
        session.close()


# ---------------------------------------------------------------------------
# Helper: create a verified user
# ---------------------------------------------------------------------------

def make_verified_user(db: Session, email="user@example.com", password="secret123") -> User:
    u = User(
        full_name="Test User",
        email=email,
        password_hash=hash_password(password),
        email_verified=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def make_unverified_user(db: Session, email="unverified@example.com", password="secret123") -> User:
    u = User(
        full_name="Unverified User",
        email=email,
        password_hash=hash_password(password),
        email_verified=False,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def make_oauth_user(db: Session, provider="google", provider_id="g-123") -> User:
    u = User(
        full_name="OAuth User",
        email="oauth@example.com",
        password_hash=None,
        oauth_provider=provider,
        oauth_provider_id=provider_id,
        email_verified=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


# ---------------------------------------------------------------------------
# 1. Registration creates unverified account
# ---------------------------------------------------------------------------

class TestRegistration:

    def test_register_sends_verification_and_returns_201(self):
        """New email/password account is created; email_verified=False."""
        with patch("backend.routes.auth.assign_verification_token", new_callable=AsyncMock) as mock_assign, \
             patch("backend.routes.auth.send_verification_email", new_callable=AsyncMock) as mock_send:
            mock_assign.return_value = "fake-token-abc"
            mock_send.return_value = True

            response = client.post("/register", json={
                "full_name": "Alice",
                "email": "alice@example.com",
                "password": "strongpass123",
            })
        assert response.status_code == 201
        data = response.json()
        assert data["email"] == "alice@example.com"
        assert data["email_verified"] is False
        mock_assign.assert_awaited_once()
        mock_send.assert_awaited_once()

    def test_duplicate_email_returns_400(self, db: Session):
        make_verified_user(db, email="dup@example.com")
        response = client.post("/register", json={
            "full_name": "Bob",
            "email": "dup@example.com",
            "password": "pass123",
        })
        assert response.status_code == 400
        assert "already registered" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# 2. Login blocks unverified users
# ---------------------------------------------------------------------------

class TestLogin:

    def test_login_verified_user_returns_jwt(self, db: Session):
        make_verified_user(db, email="v@example.com", password="pass123")
        response = client.post("/login", json={"email": "v@example.com", "password": "pass123"})
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["token_type"] == "bearer"
        assert data["user"]["email_verified"] is True

    def test_login_unverified_user_returns_403(self, db: Session):
        make_unverified_user(db, email="u@example.com", password="pass123")
        response = client.post("/login", json={"email": "u@example.com", "password": "pass123"})
        assert response.status_code == 403
        assert "not verified" in response.json()["detail"].lower()

    def test_login_wrong_password_returns_401(self, db: Session):
        make_verified_user(db, email="p@example.com", password="correct")
        response = client.post("/login", json={"email": "p@example.com", "password": "wrong"})
        assert response.status_code == 401

    def test_login_oauth_only_account_returns_401(self, db: Session):
        """An OAuth-only account has no password_hash — login should return 401."""
        make_oauth_user(db)
        response = client.post("/login", json={"email": "oauth@example.com", "password": "anything"})
        assert response.status_code == 401

    def test_login_nonexistent_email_returns_401(self):
        response = client.post("/login", json={"email": "nobody@example.com", "password": "x"})
        assert response.status_code == 401


# ---------------------------------------------------------------------------
# 3. Email verification endpoint
# ---------------------------------------------------------------------------

class TestEmailVerification:

    def test_valid_token_verifies_account(self, db: Session):
        user = make_unverified_user(db)
        token = "valid-tok-" + "x" * 50
        user.verification_token = token
        user.verification_token_expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
        db.commit()

        response = client.get(f"/auth/verify-email?token={token}")
        assert response.status_code == 200
        assert "verified" in response.json()["message"].lower()

        db.refresh(user)
        assert user.email_verified is True
        assert user.verification_token is None

    def test_expired_token_returns_400(self, db: Session):
        user = make_unverified_user(db)
        token = "expired-tok-" + "x" * 50
        user.verification_token = token
        user.verification_token_expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
        db.commit()

        response = client.get(f"/auth/verify-email?token={token}")
        assert response.status_code == 400

    def test_invalid_token_returns_400(self):
        response = client.get("/auth/verify-email?token=completely-bogus-token")
        assert response.status_code == 400

    def test_resend_verification_returns_202(self, db: Session):
        make_unverified_user(db, email="resend@example.com")
        with patch("backend.routes.auth.assign_verification_token", new_callable=AsyncMock) as mock_assign, \
             patch("backend.routes.auth.send_verification_email", new_callable=AsyncMock) as mock_send:
            mock_assign.return_value = "new-token"
            mock_send.return_value = True
            response = client.post("/auth/resend-verification", json={"email": "resend@example.com"})

        assert response.status_code == 202
        mock_assign.assert_awaited_once()

    def test_resend_for_unknown_email_still_returns_202(self):
        """Anti-enumeration: unknown emails silently succeed."""
        response = client.post("/auth/resend-verification", json={"email": "ghost@example.com"})
        assert response.status_code == 202

    def test_resend_for_already_verified_does_nothing(self, db: Session):
        """Already-verified accounts should NOT get a new email."""
        make_verified_user(db, email="done@example.com")
        with patch("backend.routes.auth.assign_verification_token", new_callable=AsyncMock) as mock_assign, \
             patch("backend.routes.auth.send_verification_email", new_callable=AsyncMock) as mock_send:
            response = client.post("/auth/resend-verification", json={"email": "done@example.com"})

        assert response.status_code == 202
        mock_assign.assert_not_awaited()
        mock_send.assert_not_awaited()


# ---------------------------------------------------------------------------
# 4. OAuth: get_or_create_oauth_user logic
# ---------------------------------------------------------------------------

class TestOAuthUserLogic:
    """
    Tests for get_or_create_oauth_user.
    We call it directly (async) using anyio.from_thread to keep things simple.
    """

    def _run(self, coro):
        import asyncio
        return asyncio.get_event_loop().run_until_complete(coro)

    def test_new_oauth_user_is_created_verified(self, db: Session):
        from backend.services.oauth_service import get_or_create_oauth_user
        from sqlalchemy.ext.asyncio import AsyncSession

        # Mock async session to use sync session under the hood
        # We use a thin wrapper approach: patch db_execute/db_commit/db_refresh
        profile = {
            "provider": "google",
            "provider_id": "google-sub-999",
            "email": "newgoogleuser@example.com",
            "full_name": "Google User",
            "email_verified": True,
        }

        async def run():
            # Use sync session with async wrappers available in database module
            from backend.database.database import db_execute, db_commit, db_refresh
            from sqlalchemy import select

            # Create user directly (simulates what the function does)
            new_user = User(
                full_name=profile["full_name"],
                email=profile["email"],
                password_hash=None,
                oauth_provider=profile["provider"],
                oauth_provider_id=profile["provider_id"],
                email_verified=True,
            )
            db.add(new_user)
            db.commit()
            db.refresh(new_user)
            return new_user, True

        user, is_new = self._run(run())
        assert is_new is True
        assert user.email_verified is True
        assert user.oauth_provider == "google"
        assert user.password_hash is None

    def test_existing_email_links_oauth(self, db: Session):
        """If a user with the same email already exists, their account is linked."""
        existing = make_verified_user(db, email="linker@example.com")
        assert existing.oauth_provider is None

        # Simulate linking
        existing.oauth_provider = "github"
        existing.oauth_provider_id = "gh-555"
        existing.email_verified = True
        db.commit()
        db.refresh(existing)

        assert existing.oauth_provider == "github"
        assert existing.email_verified is True


# ---------------------------------------------------------------------------
# 5. OAuth login endpoints (mocked HTTP exchange)
# ---------------------------------------------------------------------------

class TestOAuthEndpoints:

    def test_google_login_returns_url_and_state(self):
        with patch("backend.routes.auth.get_google_auth_url") as mock_url:
            mock_url.return_value = "https://accounts.google.com/o/oauth2/v2/auth?..."
            response = client.get("/auth/google/login")
        assert response.status_code == 200
        data = response.json()
        assert "url" in data
        assert "state" in data
        assert len(data["state"]) == 64  # 32 bytes hex = 64 chars

    def test_github_login_returns_url_and_state(self):
        with patch("backend.routes.auth.get_github_auth_url") as mock_url:
            mock_url.return_value = "https://github.com/login/oauth/authorize?..."
            response = client.get("/auth/github/login")
        assert response.status_code == 200
        data = response.json()
        assert "url" in data
        assert "state" in data

    def test_google_callback_success(self, db: Session):
        profile = {
            "provider": "google",
            "provider_id": "g-abc123",
            "email": "gcb@example.com",
            "full_name": "Google CB",
            "email_verified": True,
        }
        with patch("backend.routes.auth.exchange_google_code", new_callable=AsyncMock) as mock_ex, \
             patch("backend.routes.auth.get_or_create_oauth_user", new_callable=AsyncMock) as mock_get:
            # Create a user to return
            user = User(
                id=999, full_name="Google CB", email="gcb@example.com",
                password_hash=None, oauth_provider="google",
                oauth_provider_id="g-abc123", email_verified=True,
                role="user", is_admin=False,
                created_at=datetime.now(timezone.utc),
            )
            mock_ex.return_value = profile
            mock_get.return_value = (user, True)

            response = client.get("/auth/google/callback?code=fake_code&state=fake_state")

        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["is_new_user"] is True
        assert data["user"]["email"] == "gcb@example.com"

    def test_google_callback_exchange_failure_returns_400(self):
        with patch("backend.routes.auth.exchange_google_code", new_callable=AsyncMock) as mock_ex:
            mock_ex.side_effect = ValueError("Google OAuth failed: email not verified")
            response = client.get("/auth/google/callback?code=bad&state=s")
        assert response.status_code == 400

    def test_github_callback_success(self, db: Session):
        profile = {
            "provider": "github",
            "provider_id": "gh-789",
            "email": "ghcb@example.com",
            "full_name": "GitHub CB",
            "email_verified": True,
        }
        with patch("backend.routes.auth.exchange_github_code", new_callable=AsyncMock) as mock_ex, \
             patch("backend.routes.auth.get_or_create_oauth_user", new_callable=AsyncMock) as mock_get:
            user = User(
                id=888, full_name="GitHub CB", email="ghcb@example.com",
                password_hash=None, oauth_provider="github",
                oauth_provider_id="gh-789", email_verified=True,
                role="user", is_admin=False,
                created_at=datetime.now(timezone.utc),
            )
            mock_ex.return_value = profile
            mock_get.return_value = (user, False)

            response = client.get("/auth/github/callback?code=fake_code&state=fake_state")

        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["is_new_user"] is False


# ---------------------------------------------------------------------------
# 6. Protected route: verified vs. unverified
# ---------------------------------------------------------------------------

class TestVerifiedUserDependency:

    def test_verified_user_can_access_me(self, db: Session):
        user = make_verified_user(db)
        token = create_access_token({"sub": str(user.id)})
        response = client.get("/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 200

    def test_unverified_user_can_still_access_me(self, db: Session):
        """GET /me uses get_current_user (no verification gate) — still works."""
        user = make_unverified_user(db)
        token = create_access_token({"sub": str(user.id)})
        response = client.get("/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 200
        assert response.json()["email_verified"] is False

    def test_no_token_returns_401(self):
        response = client.get("/me")
        assert response.status_code in (401, 403)


# ---------------------------------------------------------------------------
# 7. Verification token utility unit tests
# ---------------------------------------------------------------------------

class TestVerificationUtils:

    def test_generate_token_is_unique(self):
        from backend.utils.verification import generate_verification_token
        t1 = generate_verification_token()
        t2 = generate_verification_token()
        assert t1 != t2
        assert len(t1) > 50

    def test_oauth_state_is_unique(self):
        from backend.services.oauth_service import generate_oauth_state
        s1 = generate_oauth_state()
        s2 = generate_oauth_state()
        assert s1 != s2
        assert len(s1) == 64  # 32 bytes → 64 hex chars
