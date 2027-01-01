"""golf: the lowest score wins

Revision ID: e3f5a7b9c1d4
Revises: d2e4f6a8b0c3
Create Date: 2027-01-01 00:00:00.000000

"""

from alembic import op

revision: str = "e3f5a7b9c1d4"
down_revision: str = "d2e4f6a8b0c3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        INSERT INTO score_directions (id, mode, variant, mode_key, variant_key, lower_is_better)
        VALUES (gen_random_uuid(), 'Golf', NULL, 'golf', '', true)
        ON CONFLICT ON CONSTRAINT uq_score_direction DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM score_directions WHERE mode_key = 'golf'")
