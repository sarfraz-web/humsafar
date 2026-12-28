"""Member photos, consent, browser push and review evidence."""

from pathlib import Path

from alembic import op

revision = "20261228_0007"
down_revision = "20261228_0006"


def upgrade():
    for sql in Path(__file__).with_suffix(".sql").read_text().split(";"):
        if sql.strip():
            op.execute(sql)


def downgrade():
    op.drop_index("review_age", table_name="account_reviews")
    for table in ("push_devices", "shared_trips", "trusted_links", "member_photos"):
        op.drop_table(table)
    for column in ("evidence", "reviewed_by"):
        op.drop_column("account_reviews", column)
