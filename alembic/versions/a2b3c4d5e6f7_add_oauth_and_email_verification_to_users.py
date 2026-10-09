"""add_oauth_and_email_verification_to_users

Revision ID: a2b3c4d5e6f7
Revises: a1b2c3d4e5f6
Create Date: 2026-10-08 18:00:00.000000

Adds OAuth provider linking and email verification columns to the users table:
  - password_hash: make nullable (OAuth users have no local password)
  - oauth_provider: VARCHAR(32) — "google" | "github" | NULL
  - oauth_provider_id: VARCHAR(128) — opaque provider user ID
  - email_verified: BOOLEAN — False until user clicks verification link
  - verification_token: VARCHAR(128) — one-time token stored here
  - verification_token_expires_at: TIMESTAMPTZ — token expiry
"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a2b3c4d5e6f7'
down_revision = 'f1a2b3c4d5e6'
branch_labels = None

depends_on = None


def upgrade() -> None:
    # Make password_hash nullable — existing rows keep their hashes.
    # PostgreSQL allows this without a table rewrite.
    op.alter_column(
        'users',
        'password_hash',
        existing_type=sa.String(255),
        nullable=True,
    )

    # OAuth provider columns
    op.add_column('users', sa.Column('oauth_provider', sa.String(32), nullable=True))
    op.add_column('users', sa.Column('oauth_provider_id', sa.String(128), nullable=True))
    op.create_index('ix_users_oauth_provider_id', 'users', ['oauth_provider_id'])

    # Email verification columns
    op.add_column(
        'users',
        sa.Column(
            'email_verified',
            sa.Boolean(),
            nullable=False,
            server_default=sa.text('false'),
        ),
    )
    op.add_column('users', sa.Column('verification_token', sa.String(128), nullable=True))
    op.add_column(
        'users',
        sa.Column(
            'verification_token_expires_at',
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )
    op.create_unique_constraint(
        'uq_users_verification_token', 'users', ['verification_token']
    )
    op.create_index('ix_users_verification_token', 'users', ['verification_token'])

    # Mark all EXISTING email/password users as verified so they are NOT locked out.
    # (They registered before verification existed, so we trust their emails.)
    op.execute(
        "UPDATE users SET email_verified = true WHERE password_hash IS NOT NULL"
    )


def downgrade() -> None:
    op.drop_index('ix_users_verification_token', table_name='users')
    op.drop_constraint('uq_users_verification_token', 'users', type_='unique')
    op.drop_column('users', 'verification_token_expires_at')
    op.drop_column('users', 'verification_token')
    op.drop_column('users', 'email_verified')
    op.drop_index('ix_users_oauth_provider_id', table_name='users')
    op.drop_column('users', 'oauth_provider_id')
    op.drop_column('users', 'oauth_provider')
    op.alter_column(
        'users',
        'password_hash',
        existing_type=sa.String(255),
        nullable=False,
    )
