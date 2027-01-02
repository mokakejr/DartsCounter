"""la boutique : capsules gagnées et fonds achetés

Revision ID: c9e5a1f3b7d4
Revises: b8d4f0e2a6c3
Create Date: 2027-01-02 12:00:00.000000

"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "c9e5a1f3b7d4"
down_revision: str = "b8d4f0e2a6c3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "capsule_moves",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("player_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("players.id", ondelete="CASCADE"), nullable=False),
        sa.Column("game_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("games.id", ondelete="CASCADE"), nullable=True),
        sa.Column("source", sa.Text(), nullable=True),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("detail", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("player_id", "game_id"),
        sa.UniqueConstraint("player_id", "source"),
    )
    op.create_index("ix_capsule_moves_player_id", "capsule_moves", ["player_id"])
    op.create_index("ix_capsule_moves_game_id", "capsule_moves", ["game_id"])
    op.create_table(
        "player_items",
        sa.Column("player_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("players.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("item_id", sa.Text(), primary_key=True),
        sa.Column("price", sa.Integer(), nullable=False),
        sa.Column("bought_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    # Le cadeau d'ouverture : 5 capsules par partie déjà jouée à plusieurs, 250 au plus (un fond commun).
    op.execute(
        """
        INSERT INTO capsule_moves (id, player_id, day, amount, detail)
        SELECT gen_random_uuid(), player_id, (now() AT TIME ZONE 'Europe/Paris')::date, amount,
               jsonb_build_array(jsonb_build_object('label', 'Cadeau d’ouverture', 'amount', amount))
        FROM (
            SELECT gp.player_id, LEAST(250, 5 * count(*))::int AS amount
            FROM game_players gp
            WHERE (SELECT count(*) FROM game_players o WHERE o.game_id = gp.game_id) > 1
            GROUP BY gp.player_id
        ) played
        """
    )


def downgrade() -> None:
    op.drop_table("player_items")
    op.drop_table("capsule_moves")
