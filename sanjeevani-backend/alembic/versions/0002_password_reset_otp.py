"""Add user.tokenVersion and password_reset_otp table"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0002_password_reset_otp"
down_revision = "0001_initial_auth"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "user",
        sa.Column("tokenVersion", sa.Integer(), server_default="0", nullable=False),
    )
    op.create_table(
        "password_reset_otp",
        sa.Column("id", sa.String(), nullable=False),
        sa.Column("email", sa.String(), nullable=False),
        sa.Column("otp_hash", sa.String(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempts", sa.Integer(), server_default="0", nullable=False),
        sa.Column("used", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("reset_jti", sa.String(), nullable=True),
        sa.Column("reset_used", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_password_reset_otp_email", "password_reset_otp", ["email"])
    op.create_index("ix_password_reset_otp_reset_jti", "password_reset_otp", ["reset_jti"])


def downgrade() -> None:
    op.drop_index("ix_password_reset_otp_reset_jti", table_name="password_reset_otp")
    op.drop_index("ix_password_reset_otp_email", table_name="password_reset_otp")
    op.drop_table("password_reset_otp")
    op.drop_column("user", "tokenVersion")
