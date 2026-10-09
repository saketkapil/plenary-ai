"""
backend/services/email_service.py

Async SMTP helper for transactional email (primarily email-address verification).

Design notes
------------
* All SMTP credentials come from ``backend.config.settings`` — no secrets
  are ever hardcoded here.
* If SMTP_USER / SMTP_PASSWORD / SMTP_FROM_EMAIL are not set (local dev),
  the service logs the verification link to stdout instead of failing loudly.
  This makes the feature work in "development-only" mode without an email
  account.
* Uses ``aiosmtplib`` for true async SMTP.  If it is not installed the
  function falls back to the stdlib ``smtplib`` in a thread-pool executor.
"""

from __future__ import annotations

import asyncio
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from functools import partial
from typing import Optional

from backend.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _build_verification_email(
    to_email: str,
    to_name: str,
    verify_url: str,
) -> MIMEMultipart:
    """Build the MIME verification email."""
    msg = MIMEMultipart("alternative")
    msg["Subject"] = "Verify your Plenary AI email address"
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
    msg["To"] = to_email

    plain = (
        f"Hi {to_name},\n\n"
        "Please verify your email address by clicking the link below:\n\n"
        f"{verify_url}\n\n"
        "This link expires in 24 hours.\n\n"
        "If you did not create a Plenary AI account, you can safely ignore this email.\n\n"
        "— The Plenary AI team"
    )
    html = f"""\
<html>
  <body style="font-family: Arial, sans-serif; color: #222; background: #f6f8fa; padding: 24px;">
    <div style="max-width: 560px; margin: 0 auto; background: #fff; border-radius: 8px;
                padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
      <h2 style="color: #6c47ff; margin-top: 0;">Verify your email address</h2>
      <p>Hi <strong>{to_name}</strong>,</p>
      <p>Thanks for signing up for Plenary AI. Click the button below to verify your
         email address and activate your account.</p>
      <p style="margin: 28px 0;">
        <a href="{verify_url}"
           style="background: #6c47ff; color: #fff; padding: 12px 28px;
                  border-radius: 6px; text-decoration: none; font-weight: bold;">
          Verify Email
        </a>
      </p>
      <p style="font-size: 13px; color: #666;">
        Or copy and paste this link:<br>
        <a href="{verify_url}" style="color: #6c47ff;">{verify_url}</a>
      </p>
      <p style="font-size: 12px; color: #aaa; margin-top: 32px;">
        This link expires in 24 hours. If you did not create an account, ignore this email.
      </p>
    </div>
  </body>
</html>
"""
    msg.attach(MIMEText(plain, "plain"))
    msg.attach(MIMEText(html, "html"))
    return msg


def _send_via_smtplib(msg: MIMEMultipart) -> None:
    """Synchronous send — runs in a thread-pool so it never blocks the event loop."""
    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
        server.ehlo()
        server.starttls()
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

async def send_verification_email(
    to_email: str,
    to_name: str,
    token: str,
) -> bool:
    """
    Send an account-verification email.

    Returns True on success, False if SMTP is not configured (dev mode).
    Never raises — failures are logged so they don't break the register flow.
    """
    verify_url = (
        f"{settings.FRONTEND_URL.rstrip('/')}"
        f"/auth/verify-email?token={token}"
    )

    # ── Dev / No-SMTP mode ────────────────────────────────────────────────
    if not all([settings.SMTP_USER, settings.SMTP_PASSWORD, settings.SMTP_FROM_EMAIL]):
        logger.warning(
            "[email_service] SMTP not configured — printing verification link to console.\n"
            "  To: %s\n  Verification URL: %s",
            to_email,
            verify_url,
        )
        return False  # caller can decide to still return 201

    # ── Real SMTP send ─────────────────────────────────────────────────────
    msg = _build_verification_email(to_email, to_name, verify_url)
    try:
        # Try aiosmtplib first (async SMTP) ─────────────────────────────
        try:
            import aiosmtplib  # optional fast-path
            await aiosmtplib.send(
                msg,
                hostname=settings.SMTP_HOST,
                port=settings.SMTP_PORT,
                start_tls=True,
                username=settings.SMTP_USER,
                password=settings.SMTP_PASSWORD,
            )
        except ImportError:
            # Fall back to stdlib smtplib in a thread so we don't block.
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(None, partial(_send_via_smtplib, msg))

        logger.info("[email_service] Verification email sent to %s", to_email)
        return True

    except Exception as exc:  # noqa: BLE001
        logger.error(
            "[email_service] Failed to send verification email to %s: %s",
            to_email,
            exc,
            exc_info=True,
        )
        return False
