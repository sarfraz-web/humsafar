"""Dispute escalation and manual account review."""

from pathlib import Path

from alembic import op

revision = "20261228_0006"
down_revision = "20261228_0005"


def upgrade():
    for sql in Path(__file__).with_suffix(".sql").read_text().split(";"):
        if sql.strip():
            op.execute(sql)


def downgrade():
    op.drop_table("account_reviews")
    for column in ("reviewer", "appeal", "decision", "escalated"):
        op.drop_column("reports", column)
