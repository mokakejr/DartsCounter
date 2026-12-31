"""add call_url to leagues

Revision ID: c1d2e3f4a5b7
Revises: b8c9d0e1f2a3
Create Date: 2026-12-31 00:00:00.000000

"""

import sqlalchemy as sa
from alembic import op

revision: str = "c1d2e3f4a5b7"
down_revision: str = "b8c9d0e1f2a3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("leagues", sa.Column("call_url", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("leagues", "call_url")
