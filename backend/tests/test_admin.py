"""
backend/tests/test_admin.py

Test suite for the Admin Panel API endpoints.

Verifies:
- Unauthenticated access returns 401/403
- Non-admin user (role='user') returns 403
- Admin user (role='admin') returns 200 on all admin endpoints
- Role update endpoint (PATCH /admin/users/{id}/role)
- Self-demotion safety check
"""

import pytest
from unittest.mock import MagicMock, patch, AsyncMock
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session

from backend.main import app
from backend.database.database import Base, get_db
from backend.models.user import User
from backend.utils.security import hash_password
from backend.auth.jwt_handler import create_access_token


# ---------------------------------------------------------------------------
# Test Database Setup (SQLite in-memory)
# ---------------------------------------------------------------------------

SQLALCHEMY_DATABASE_URL = "sqlite:///./test_admin.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def setup_database():
    """Create tables before each test, drop after."""
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db():
    """Provide a test database session."""
    session = TestSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def regular_user(db: Session):
    """Create a regular (non-admin) user."""
    user = User(
        full_name="Regular User",
        email="user@example.com",
        password_hash=hash_password("password123"),
        role="user",
        is_admin=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture
def admin_user(db: Session):
    """Create an admin user."""
    user = User(
        full_name="Admin User",
        email="admin@example.com",
        password_hash=hash_password("admin123"),
        role="admin",
        is_admin=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture
def regular_token(regular_user: User):
    """JWT token for the regular user."""
    return create_access_token(data={"sub": str(regular_user.id)})


@pytest.fixture
def admin_token(admin_user: User):
    """JWT token for the admin user."""
    return create_access_token(data={"sub": str(admin_user.id)})


client = TestClient(app)


# ---------------------------------------------------------------------------
# Test: Unauthenticated Access (401)
# ---------------------------------------------------------------------------

class TestUnauthenticatedAccess:
    """All admin endpoints must return 401/403 without a valid JWT."""

    ADMIN_ENDPOINTS = [
        ("GET", "/admin/stats"),
        ("GET", "/admin/users"),
        ("GET", "/admin/meetings"),
        ("GET", "/admin/processing"),
        ("GET", "/admin/ai-usage"),
        ("GET", "/admin/health"),
    ]

    @pytest.mark.parametrize("method,path", ADMIN_ENDPOINTS)
    def test_no_token_returns_401(self, method, path):
        """Endpoints without Authorization header should return 401 Unauthorized."""
        if method == "GET":
            response = client.get(path)
        elif method == "PATCH":
            response = client.patch(path, json={"role": "admin"})
        assert response.status_code in (401, 403)


# ---------------------------------------------------------------------------
# Test: Non-Admin Access (403)
# ---------------------------------------------------------------------------

class TestNonAdminAccess:
    """Non-admin users must be rejected with 403 on all admin endpoints."""

    ADMIN_ENDPOINTS = [
        ("GET", "/admin/stats"),
        ("GET", "/admin/users"),
        ("GET", "/admin/meetings"),
        ("GET", "/admin/processing"),
        ("GET", "/admin/ai-usage"),
        ("GET", "/admin/health"),
    ]

    @pytest.mark.parametrize("method,path", ADMIN_ENDPOINTS)
    def test_regular_user_returns_403(self, method, path, regular_token):
        headers = {"Authorization": f"Bearer {regular_token}"}
        if method == "GET":
            response = client.get(path, headers=headers)
        elif method == "PATCH":
            response = client.patch(path, json={"role": "admin"}, headers=headers)
        assert response.status_code == 403
        assert "Admin privileges required" in response.json().get("detail", "")


# ---------------------------------------------------------------------------
# Test: Admin Access (200)
# ---------------------------------------------------------------------------

class TestAdminAccess:
    """Admin users should get 200 on all admin GET endpoints."""

    def test_stats_endpoint(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.get("/admin/stats", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert "total_users" in data
        assert "total_meetings" in data
        assert "total_processed" in data
        assert "total_failed" in data

    def test_users_endpoint(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.get("/admin/users", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert "users" in data
        assert "total" in data
        assert "page" in data
        assert data["total"] >= 1  # At least the admin user

    def test_users_search(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.get("/admin/users?q=admin", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert data["total"] >= 1

    def test_users_role_filter(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.get("/admin/users?role=admin", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert all(u["role"] == "admin" for u in data["users"])

    def test_meetings_endpoint(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.get("/admin/meetings", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert "meetings" in data
        assert "total" in data

    def test_processing_endpoint(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.get("/admin/processing", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert "queued_count" in data
        assert "processing_count" in data
        assert "workers" in data

    def test_ai_usage_endpoint(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.get("/admin/ai-usage", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert "total_tokens" in data
        assert "models" in data

    def test_health_endpoint(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.get("/admin/health", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert "overall_status" in data
        assert "components" in data
        assert len(data["components"]) > 0


# ---------------------------------------------------------------------------
# Test: Role Update (PATCH /admin/users/{id}/role)
# ---------------------------------------------------------------------------

class TestRoleUpdate:
    """Test role management endpoint."""

    def test_promote_user_to_admin(self, admin_token, regular_user):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.patch(
            f"/admin/users/{regular_user.id}/role",
            json={"role": "admin"},
            headers=headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert data["role"] == "admin"
        assert data["is_admin"] is True

    def test_demote_admin_to_user(self, admin_token, regular_user, db):
        # First promote regular_user to admin
        regular_user.role = "admin"
        regular_user.is_admin = True
        db.commit()

        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.patch(
            f"/admin/users/{regular_user.id}/role",
            json={"role": "user"},
            headers=headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert data["role"] == "user"
        assert data["is_admin"] is False

    def test_self_demotion_blocked(self, admin_token, admin_user):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.patch(
            f"/admin/users/{admin_user.id}/role",
            json={"role": "user"},
            headers=headers,
        )
        assert response.status_code == 400
        assert "Cannot demote your own" in response.json()["detail"]

    def test_invalid_role_rejected(self, admin_token, regular_user):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.patch(
            f"/admin/users/{regular_user.id}/role",
            json={"role": "superadmin"},
            headers=headers,
        )
        assert response.status_code == 400

    def test_nonexistent_user_404(self, admin_token):
        headers = {"Authorization": f"Bearer {admin_token}"}
        response = client.patch(
            "/admin/users/99999/role",
            json={"role": "admin"},
            headers=headers,
        )
        assert response.status_code == 404

    def test_non_admin_cannot_update_role(self, regular_token, regular_user):
        headers = {"Authorization": f"Bearer {regular_token}"}
        response = client.patch(
            f"/admin/users/{regular_user.id}/role",
            json={"role": "admin"},
            headers=headers,
        )
        assert response.status_code == 403
