"""Trip operations, rider preferences and audit trail."""

from pathlib import Path

from alembic import op

revision = "20261228_0005"
down_revision = "20261228_0004"


def upgrade():
    for sql in Path(__file__).with_suffix(".sql").read_text().split(";"):
        if sql.strip():
            op.execute(sql)


def downgrade():
    for name in ("referral_codes", "reading", "favourites", "watches", "restrictions", "activity"):
        op.drop_table(name)
    for name in ("booking_me", "driver_supply", "rating_subject", "report_pending"):
        op.drop_index(name)
    for table, columns in {
        "rides": "phase approval verified_only preferences fee_bps commission_bps",
        "bookings": (
            "decision boarding check_code fee seat_numbers first_leg "
            "last_leg promo discount referrer"
        ),
        "reviews": "comment",
        "profiles": "discoverable",
    }.items():
        for column in columns.split():
            op.drop_column(table, column)
