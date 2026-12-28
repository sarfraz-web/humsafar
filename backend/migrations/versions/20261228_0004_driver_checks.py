"""Scoped driver verification decisions."""

from pathlib import Path

from alembic import op

revision = "20261228_0004"
down_revision = "20261228_0003"


def upgrade():
    for statement in Path(__file__).with_suffix(".sql").read_text().split(";"):
        if statement.strip():
            op.execute(statement)


def downgrade():
    op.drop_table("driver_checks")
