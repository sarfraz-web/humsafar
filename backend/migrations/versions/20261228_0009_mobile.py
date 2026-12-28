"""Mobile login bindings and short lived verification challenges."""

from pathlib import Path

from alembic import op

revision = "20261228_0009"
down_revision = "20261228_0008"


def upgrade():
    for sql in Path(__file__).with_suffix(".sql").read_text().split(";"):
        if sql.strip():
            op.execute(sql)


def downgrade():
    op.drop_table("mobile_codes")
    op.drop_table("mobile_logins")
