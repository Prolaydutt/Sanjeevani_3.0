"""Add pgvector extension and knowledge_chunks table"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0003_knowledge_chunks"
down_revision = "0002_password_reset_otp"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS knowledge_chunks (
            id        TEXT PRIMARY KEY,
            source    TEXT NOT NULL,
            title     TEXT NOT NULL,
            content   TEXT NOT NULL,
            metadata  JSONB NOT NULL,
            embedding VECTOR(768) NOT NULL
        )
        """
    )
    op.create_index("ix_knowledge_chunks_source", "knowledge_chunks", ["source"], if_not_exists=True)


def downgrade() -> None:
    op.drop_index("ix_knowledge_chunks_source", table_name="knowledge_chunks")
    op.drop_table("knowledge_chunks")
