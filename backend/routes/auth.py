"""
routes/auth.py

Authentication endpoints:
- POST   /register                  -> create a new user (sends verification email)
- POST   /login                     -> verify credentials, return a JWT
- GET    /me                        -> return the currently authenticated user's profile
- PATCH  /me                        -> update current user profile

OAuth 2.0:
- GET    /auth/google/login         -> redirect URL for Google OAuth (returns JSON {url, state})
- GET    /auth/google/callback      -> exchange code, issue JWT
- GET    /auth/github/login         -> redirect URL for GitHub OAuth (returns JSON {url, state})
- GET    /auth/github/callback      -> exchange code, issue JWT

Email verification:
- GET    /auth/verify-email         -> verify token from link in email
- POST   /auth/resend-verification  -> resend verification email

All routes are also mounted under /api/v1/* (see main.py).
"""

import logging
from urllib.parse import quote_plus

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import settings
from backend.database.database import get_db, db_execute, db_commit, db_refresh
from backend.models.user import User
from backend.schemas.user import (
    UserCreate, UserLogin, UserResponse, UserUpdate,
    ResendVerificationRequest, OAuthCallbackResponse,
)
from backend.utils.security import hash_password, verify_password
from backend.utils.verification import (
    assign_verification_token, verify_token, consume_token,
)
from backend.auth.jwt_handler import create_access_token
from backend.auth.dependencies import get_current_user
from backend.services.email_service import send_verification_email
from backend.services.oauth_service import (
    generate_oauth_state,
    get_google_auth_url, exchange_google_code,
    get_github_auth_url, exchange_github_code,
    get_or_create_oauth_user,
)

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Authentication"])


def _is_browser_request(request: Request) -> bool:
    """Return True if incoming HTTP request is a direct browser navigation."""
    accept = request.headers.get("accept", "")
    return "text/html" in accept and "application/json" not in accept



# ── Register ─────────────────────────────────────────────────────────────────

@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@router.post("/auth/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserCreate, db: AsyncSession = Depends(get_db)):
    """
    Create a new email/password account.

    The account is created immediately but ``email_verified`` is False.
    A verification email is dispatched (or, in dev mode, logged to console).
    The user must verify their email before accessing protected routes.
    """
    # Duplicate email check
    result = await db_execute(db, select(User).filter(User.email == user_in.email))
    existing_user = result.scalars().first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        full_name=user_in.full_name,
        email=user_in.email,
        password_hash=hash_password(user_in.password),
        email_verified=False,
    )
    db.add(new_user)
    await db_commit(db)
    await db_refresh(db, new_user)

    # Issue verification token and send email (non-blocking on failure)
    token = await assign_verification_token(db, new_user)
    await send_verification_email(new_user.email, new_user.full_name, token)

    return new_user


# ── Login ─────────────────────────────────────────────────────────────────────

@router.post("/login")
@router.post("/auth/login")
async def login(credentials: UserLogin, db: AsyncSession = Depends(get_db)):
    """
    Verify credentials and return a JWT.

    Unverified email/password accounts are rejected with 403 so that the
    frontend can prompt the user to check their inbox.
    OAuth-only accounts (no password_hash) cannot log in via this endpoint.
    """
    result = await db_execute(db, select(User).filter(User.email == credentials.email))
    user = result.scalars().first()

    # Deliberately vague error message — don't reveal whether the email
    # exists or the password was wrong, to avoid leaking account info.
    if not user or not user.password_hash or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    # Require email verification for password accounts
    if not user.email_verified:
        raise HTTPException(
            status_code=403,
            detail=(
                "Email address not verified. "
                "Please check your inbox or request a new verification email at "
                "POST /auth/resend-verification."
            ),
        )

    access_token = create_access_token(data={"sub": str(user.id)})
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": getattr(user, "role", "user"),
            "email_verified": user.email_verified,
            "oauth_provider": user.oauth_provider,
            "created_at": user.created_at.isoformat() if user.created_at else None,
        },
    }


# ── Profile ───────────────────────────────────────────────────────────────────

@router.get("/me", response_model=UserResponse)
@router.get("/auth/me", response_model=UserResponse)
async def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserResponse)
@router.patch("/auth/me", response_model=UserResponse)
async def update_current_user(
    update_data: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update current user profile (full name, email)."""
    if update_data.full_name is not None:
        current_user.full_name = update_data.full_name.strip()
    if update_data.email is not None and update_data.email != current_user.email:
        # Check if email is already taken
        result = await db_execute(db, select(User).filter(User.email == update_data.email))
        existing_user = result.scalars().first()
        if existing_user and existing_user.id != current_user.id:
            raise HTTPException(status_code=400, detail="Email already in use by another account")
        current_user.email = update_data.email

    db.add(current_user)
    await db_commit(db)
    await db_refresh(db, current_user)
    return current_user


# ── Email Verification ────────────────────────────────────────────────────────

@router.get("/auth/verify-email")
@router.get("/api/v1/auth/verify-email")
async def verify_email(
    token: str = Query(..., description="Verification token from the email link"),
    db: AsyncSession = Depends(get_db),
):
    """
    Verify an email address using the token from the verification link.

    This endpoint is called when the user clicks the link in their inbox.
    On success, ``email_verified`` is set to True and the token is cleared.
    """
    user = await verify_token(db, token)
    if user is None:
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired verification token. "
                   "Request a new one at POST /auth/resend-verification.",
        )
    await consume_token(db, user)
    logger.info("[auth] Email verified for user id=%s email=%s", user.id, user.email)
    return {"message": "Email verified successfully. You can now log in.", "email": user.email}


@router.post("/auth/resend-verification", status_code=202)
@router.post("/api/v1/auth/resend-verification", status_code=202)
async def resend_verification(
    body: ResendVerificationRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Re-send the verification email to the given address.

    Always returns 202 regardless of whether the email exists, to prevent
    account enumeration.
    """
    result = await db_execute(db, select(User).filter(User.email == body.email))
    user = result.scalars().first()

    # Silently skip if: unknown email, already verified, or OAuth user
    if user and not user.email_verified and not user.oauth_provider:
        token = await assign_verification_token(db, user)
        await send_verification_email(user.email, user.full_name, token)

    return {"message": "If that email is registered and unverified, a new verification link has been sent."}


# ── Google OAuth ──────────────────────────────────────────────────────────────

@router.get("/auth/google/login")
@router.get("/api/v1/auth/google/login")
async def google_login():
    """
    Return the Google OAuth authorization URL and a CSRF state token.

    The frontend must:
    1. Store ``state`` (e.g., sessionStorage).
    2. Redirect the user to ``url``.
    3. On callback, verify the returned ``state`` matches.
    """
    state = generate_oauth_state()
    try:
        url = get_google_auth_url(state)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    return {"url": url, "state": state}


@router.get("/auth/google/callback")
@router.get("/api/v1/auth/google/callback")
async def google_callback(
    request: Request,
    code: str = Query(...),
    state: str = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """
    Google OAuth callback.

    Exchange the authorization code for user info, then issue a JWT.
    Redirects browser clients to the frontend workspace callback URL,
    or returns an OAuthCallbackResponse JSON payload for API callers.
    """
    try:
        profile = await exchange_google_code(code)
    except Exception as exc:
        logger.warning("[oauth/google] Code exchange failed: %s", exc)
        if _is_browser_request(request):
            return RedirectResponse(
                url=f"{settings.FRONTEND_URL.rstrip('/')}/login?error={quote_plus(str(exc))}",
                status_code=303,
            )
        raise HTTPException(status_code=400, detail=f"Google OAuth failed: {exc}")

    user, is_new = await get_or_create_oauth_user(db, profile)
    access_token = create_access_token(data={"sub": str(user.id)})

    if _is_browser_request(request):
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL.rstrip('/')}/auth/callback?token={access_token}&provider=google",
            status_code=303,
        )

    user_resp = UserResponse.model_validate(user)
    return OAuthCallbackResponse(
        access_token=access_token,
        user=user_resp,
        is_new_user=is_new,
    )


# ── GitHub OAuth ──────────────────────────────────────────────────────────────

@router.get("/auth/github/login")
@router.get("/api/v1/auth/github/login")
async def github_login():
    """
    Return the GitHub OAuth authorization URL and a CSRF state token.

    Same flow as Google — frontend stores state, redirects user, then verifies.
    """
    state = generate_oauth_state()
    try:
        url = get_github_auth_url(state)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    return {"url": url, "state": state}


@router.get("/auth/github/callback")
@router.get("/api/v1/auth/github/callback")
async def github_callback(
    request: Request,
    code: str = Query(...),
    state: str = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """
    GitHub OAuth callback.

    Exchange the authorization code for user info, then issue a JWT.
    Redirects browser clients to the frontend workspace callback URL,
    or returns an OAuthCallbackResponse JSON payload for API callers.
    """
    try:
        profile = await exchange_github_code(code)
    except Exception as exc:
        logger.warning("[oauth/github] Code exchange failed: %s", exc)
        if _is_browser_request(request):
            return RedirectResponse(
                url=f"{settings.FRONTEND_URL.rstrip('/')}/login?error={quote_plus(str(exc))}",
                status_code=303,
            )
        raise HTTPException(status_code=400, detail=f"GitHub OAuth failed: {exc}")

    user, is_new = await get_or_create_oauth_user(db, profile)
    access_token = create_access_token(data={"sub": str(user.id)})

    if _is_browser_request(request):
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL.rstrip('/')}/auth/callback?token={access_token}&provider=github",
            status_code=303,
        )

    user_resp = UserResponse.model_validate(user)
    return OAuthCallbackResponse(
        access_token=access_token,
        user=user_resp,
        is_new_user=is_new,
    )

