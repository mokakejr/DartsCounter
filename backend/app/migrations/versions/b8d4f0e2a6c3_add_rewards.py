"""récompenses de niveau : décor et effet de victoire

Revision ID: b8d4f0e2a6c3
Revises: a7c3e9d1f5b2
Create Date: 2027-01-02 05:00:00.000000

"""

import sqlalchemy as sa
from alembic import op

revision: str = "b8d4f0e2a6c3"
down_revision: str = "a7c3e9d1f5b2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("players", sa.Column("decor", sa.Text(), nullable=True))
    op.add_column("players", sa.Column("victory", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("players", "victory")
    op.drop_column("players", "decor")
