"""Persist provider city references for rides and watches."""

from pathlib import Path

from alembic import op

revision = "20261228_0008"
down_revision = "20261228_0007"


def upgrade():
    op.execute(Path(__file__).with_suffix(".sql").read_text())


def downgrade():
    op.drop_table("city_cache")
