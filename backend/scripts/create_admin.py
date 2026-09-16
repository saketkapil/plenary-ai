"""
backend/scripts/create_admin.py

CLI tool to promote an existing user to admin or create a new admin account.

Usage:
    # Promote existing user by email
    python -m backend.scripts.create_admin promote user@example.com

    # Create new admin account
    python -m backend.scripts.create_admin create admin@example.com --name "Admin User" --password "SecurePass123"

    # If --password is omitted for create, the script prompts via getpass.
"""

import argparse
import getpass
from pathlib import Path
import sys

# Ensure repository root is in sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

# Ensure UTF-8 output on Windows consoles
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from sqlalchemy import select

from backend.database.database import SessionLocal
from backend.models.user import User
from backend.utils.security import hash_password


def promote_user(email: str) -> None:
    """Promote an existing user to admin."""
    db = SessionLocal()
    try:
        result = db.execute(select(User).where(User.email == email))
        user = result.scalars().first()

        if not user:
            print(f"[ERROR] No user found with email: {email}")
            sys.exit(1)

        if user.role == "admin" and user.is_admin:
            print(f"[INFO] User '{user.full_name}' ({email}) is already an admin.")
            return

        user.role = "admin"
        user.is_admin = True
        db.commit()
        print(f"[SUCCESS] User '{user.full_name}' ({email}) promoted to admin.")
    finally:
        db.close()


def create_admin(email: str, name: str, password: str) -> None:
    """Create a new admin user account."""
    db = SessionLocal()
    try:
        # Check if user already exists
        result = db.execute(select(User).where(User.email == email))
        existing = result.scalars().first()

        if existing:
            print(f"[WARNING] User with email {email} already exists.")
            print(f"   Use 'promote' instead: python -m backend.scripts.create_admin promote {email}")
            sys.exit(1)

        new_admin = User(
            full_name=name,
            email=email,
            password_hash=hash_password(password),
            role="admin",
            is_admin=True,
        )
        db.add(new_admin)
        db.commit()
        db.refresh(new_admin)
        print(f"[SUCCESS] Admin account created: '{name}' ({email}), user_id={new_admin.id}")
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(
        description="Plenary AI — Admin Account Management CLI",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python -m backend.scripts.create_admin promote admin@company.com
  python -m backend.scripts.create_admin create admin@company.com --name "Admin" --password "s3cret"
        """,
    )

    subparsers = parser.add_subparsers(dest="command", required=True)

    # promote command
    promote_parser = subparsers.add_parser("promote", help="Promote existing user to admin")
    promote_parser.add_argument("email", help="Email of the user to promote")

    # create command
    create_parser = subparsers.add_parser("create", help="Create a new admin account")
    create_parser.add_argument("email", help="Email for the new admin account")
    create_parser.add_argument("--name", required=True, help="Full name for the new admin")
    create_parser.add_argument("--password", default=None, help="Password (will prompt if omitted)")

    args = parser.parse_args()

    if args.command == "promote":
        promote_user(args.email)
    elif args.command == "create":
        password = args.password
        if not password:
            password = getpass.getpass("Enter password for new admin: ")
            if not password:
                print("❌ Password cannot be empty.")
                sys.exit(1)
        create_admin(args.email, args.name, password)


if __name__ == "__main__":
    main()
