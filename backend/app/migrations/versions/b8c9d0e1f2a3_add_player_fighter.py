"""add players.fighter

Le perso d'un joueur dépendait de son rang dans la liste du compteur : il est
désormais enregistré. Chacun garde celui qu'il a aujourd'hui (ordre d'arrivée).

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
Create Date: 2026-12-31 10:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b8c9d0e1f2a3"
down_revision: Union[str, Sequence[str], None] = "a7b8c9d0e1f2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

FIGHTERS = (
    "engineer", "rogue", "skeleton-warrior", "rogue-hooded", "barbarian", "druid",
    "ranger", "knight", "skeleton-mage", "mage", "skeleton-rogue", "skeleton-minion",
)


def upgrade() -> None:
    # Une valeur par défaut côté serveur : pendant le déploiement, l'ancienne
    # version crée encore des joueurs sans connaître cette colonne.
    op.add_column(
        "players", sa.Column("fighter", sa.Text(), nullable=False, server_default=FIGHTERS[0])
    )
    op.execute(
        sa.text(
            """
            UPDATE players AS p
            SET fighter = (CAST(:fighters AS text[]))[1 + (r.n - 1) % :size]
            FROM (SELECT id, row_number() OVER (ORDER BY created_at, name) AS n FROM players) AS r
            WHERE r.id = p.id
            """
        ).bindparams(fighters=list(FIGHTERS), size=len(FIGHTERS))
    )


def downgrade() -> None:
    op.drop_column("players", "fighter")
