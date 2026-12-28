"""Accounts and intercity inventory."""

from pathlib import Path

from alembic import op

revision = "20261228_0002"
down_revision = "20261203_0001"


def upgrade():
    for statement in Path(__file__).with_suffix(".sql").read_text().split(";"):
        if statement.strip():
            op.execute(statement)


def downgrade():
    for table in ("captures", "bookings", "rides", "sessions", "accounts", "invitations"):
        op.drop_table(table)
