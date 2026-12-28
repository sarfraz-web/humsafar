"""Profiles, trip communication, moderation and simulated settlements."""

from pathlib import Path

from alembic import op

revision = "20261228_0003"
down_revision = "20261228_0002"


def upgrade():
    for statement in Path(__file__).with_suffix(".sql").read_text().split(";"):
        if statement.strip():
            op.execute(statement)


def downgrade():
    for name in (
        "settlements",
        "moderators",
        "reports",
        "blocks",
        "reviews",
        "notices",
        "messages",
        "waypoints",
        "vehicles",
        "challenges",
        "profiles",
    ):
        op.drop_table(name)
