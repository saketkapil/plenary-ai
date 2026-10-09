"""
backend/services/oauth_service.py

Google OAuth 2.0 and GitHub OAuth helpers.

All client IDs, secrets, and redirect URIs come from ``backend.config.settings``
— credentials are never hardcoded.

Flow overview
-------------
1. Frontend redirects the user to the provider's authorization URL
   (returned by ``get_google_auth_url`` / ``get_github_auth_url``).
2. Provider redirects back to our callback URI with a ``code`` + ``state``.
3. ``exchange_google_code`` / ``exchange_github_code`` trade the code for an
   access token and fetch the user's profile.
4. ``get_or_create_oauth_user`` links the profile to an existing account (by
   matching the verified email) or creates a brand-new user.

Security
--------
* ``state`` is a random 32-byte hex token generated per-request and returned
  to the caller (stored in session / passed via frontend) to prevent CSRF.
* We NEVER store the provider access token — only the provider's user id.
* OAuth-created accounts are marked ``email_verified=True`` because the
  provider has already verified the address.
"""

from __future__ import annotations

import logging
import secrets
from typing import Optional, Tuple
from urllib.parse import urlencode

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import settings
from backend.database.database import db_execute, db_commit, db_refresh
from backend.models.user import User

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# State helpers
# ---------------------------------------------------------------------------

def generate_oauth_state() -> str:
    """Return a cryptographically random 32-byte hex state token."""
    return secrets.token_hex(32)


# ---------------------------------------------------------------------------
# Google OAuth
# ---------------------------------------------------------------------------

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"


def get_google_auth_url(state: str) -> str:
    """
    Build the Google OAuth 2.0 authorization URL.

    The frontend should redirect the user to this URL.  The ``state`` must be
    stored on the frontend (cookie / localStorage) and verified in the callback.
    """
    if not settings.GOOGLE_CLIENT_ID:
        raise ValueError("GOOGLE_CLIENT_ID is not configured.")
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "access_type": "offline",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_google_code(code: str) -> dict:
    """
    Exchange the authorization code for tokens and return the user-info dict.

    Raises ``httpx.HTTPStatusError`` or ``ValueError`` on failure.
    """
    async with httpx.AsyncClient(timeout=10) as client:
        # 1. Exchange code → tokens
        token_response = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "redirect_uri": settings.GOOGLE_REDIRECT_URI,
                "grant_type": "authorization_code",
            },
        )
        token_response.raise_for_status()
        tokens = token_response.json()
        access_token = tokens.get("access_token")
        if not access_token:
            raise ValueError("Google OAuth: no access_token in response")

        # 2. Fetch user info
        userinfo_response = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        userinfo_response.raise_for_status()
        userinfo = userinfo_response.json()

    email = userinfo.get("email")
    if not email:
        raise ValueError("Google OAuth: no email in user info")
    if not userinfo.get("email_verified", False):
        raise ValueError("Google OAuth: email not verified by Google")

    return {
        "provider": "google",
        "provider_id": str(userinfo["sub"]),
        "email": email,
        "full_name": userinfo.get("name", email.split("@")[0]),
        "email_verified": True,
    }


# ---------------------------------------------------------------------------
# GitHub OAuth
# ---------------------------------------------------------------------------

GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_USER_URL = "https://api.github.com/user"
GITHUB_EMAILS_URL = "https://api.github.com/user/emails"


def get_github_auth_url(state: str) -> str:
    """
    Build the GitHub OAuth authorization URL.

    The frontend should redirect the user to this URL.
    """
    if not settings.GITHUB_CLIENT_ID:
        raise ValueError("GITHUB_CLIENT_ID is not configured.")
    params = {
        "client_id": settings.GITHUB_CLIENT_ID,
        "redirect_uri": settings.GITHUB_REDIRECT_URI,
        "scope": "user:email read:user",
        "state": state,
    }
    return f"{GITHUB_AUTH_URL}?{urlencode(params)}"


async def exchange_github_code(code: str) -> dict:
    """
    Exchange the authorization code for an access token and return user info.

    GitHub may return a *private* primary email that requires an extra /user/emails
    call; this function handles that transparently.
    """
    async with httpx.AsyncClient(timeout=10) as client:
        # 1. Exchange code → access token
        token_response = await client.post(
            GITHUB_TOKEN_URL,
            headers={"Accept": "application/json"},
            data={
                "client_id": settings.GITHUB_CLIENT_ID,
                "client_secret": settings.GITHUB_CLIENT_SECRET,
                "code": code,
                "redirect_uri": settings.GITHUB_REDIRECT_URI,
            },
        )
        token_response.raise_for_status()
        tokens = token_response.json()
        access_token = tokens.get("access_token")
        if not access_token:
            raise ValueError("GitHub OAuth: no access_token in response")

        auth_header = {"Authorization": f"Bearer {access_token}"}

        # 2. Fetch user profile
        user_response = await client.get(GITHUB_USER_URL, headers=auth_header)
        user_response.raise_for_status()
        profile = user_response.json()

        # 3. Resolve primary verified email
        email: Optional[str] = profile.get("email")  # may be None for private accounts
        if not email:
            emails_response = await client.get(GITHUB_EMAILS_URL, headers=auth_header)
            emails_response.raise_for_status()
            for entry in emails_response.json():
                if entry.get("primary") and entry.get("verified"):
                    email = entry["email"]
                    break

    if not email:
        raise ValueError(
            "GitHub OAuth: no verified primary email found. "
            "Please ensure your GitHub account has a verified email address."
        )

    full_name: str = (
        profile.get("name")
        or profile.get("login")
        or email.split("@")[0]
    )

    return {
        "provider": "github",
        "provider_id": str(profile["id"]),
        "email": email,
        "full_name": full_name,
        "email_verified": True,
    }


# ---------------------------------------------------------------------------
# Account linking / creation
# ---------------------------------------------------------------------------

async def get_or_create_oauth_user(
    db: AsyncSession,
    profile: dict,
) -> Tuple[User, bool]:
    """
    Return (user, is_new_user) for the given OAuth profile dict.

    Linking logic
    -------------
    1. Look up by (provider, provider_id) — fastest path for returning users.
    2. Look up by email — links an OAuth account to an existing email/password
       account (the provider already verified the email, so it is safe).
    3. Create a brand-new user — first-time OAuth sign-up.

    In all cases ``email_verified`` is set to True because the OAuth provider
    has confirmed ownership of the address.
    """
    provider = profile["provider"]
    provider_id = profile["provider_id"]
    email = profile["email"].lower()
    full_name = profile["full_name"]

    # ── 1. Match by provider + provider_id ───────────────────────────────
    stmt = select(User).filter(
        User.oauth_provider == provider,
        User.oauth_provider_id == provider_id,
    )
    result = await db_execute(db, stmt)
    user: Optional[User] = result.scalars().first()
    if user:
        # Update name if provider gave us a newer value
        if full_name and user.full_name != full_name:
            user.full_name = full_name
        user.email_verified = True
        await db_commit(db)
        await db_refresh(db, user)
        return user, False

    # ── 2. Match by email — link OAuth to existing account ────────────────
    stmt = select(User).filter(User.email == email)
    result = await db_execute(db, stmt)
    existing: Optional[User] = result.scalars().first()
    if existing:
        # Safe to link: provider has verified the email address.
        logger.info(
            "[oauth] Linking %s account (provider_id=%s) to existing user id=%s (email=%s)",
            provider, provider_id, existing.id, email,
        )
        existing.oauth_provider = provider
        existing.oauth_provider_id = provider_id
        existing.email_verified = True  # provider verified it
        await db_commit(db)
        await db_refresh(db, existing)
        return existing, False

    # ── 3. Create new user ────────────────────────────────────────────────
    new_user = User(
        full_name=full_name,
        email=email,
        password_hash=None,          # OAuth users have no local password
        oauth_provider=provider,
        oauth_provider_id=provider_id,
        email_verified=True,         # provider verified the address
    )
    db.add(new_user)
    await db_commit(db)
    await db_refresh(db, new_user)
    logger.info(
        "[oauth] Created new user id=%s via %s (email=%s)", new_user.id, provider, email
    )
    return new_user, True
