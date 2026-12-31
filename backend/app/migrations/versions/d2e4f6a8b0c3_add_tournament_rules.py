"""add rules to tournaments

Revision ID: d2e4f6a8b0c3
Revises: c1d2e3f4a5b7
Create Date: 2026-12-31 00:00:00.000000

"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "d2e4f6a8b0c3"
down_revision: str = "c1d2e3f4a5b7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tournaments", sa.Column("rules", JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("tournaments", "rules")
