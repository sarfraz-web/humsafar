"""Enable PostGIS for intercity places and route geometry."""

from alembic import op

revision = "20261203_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")


def downgrade() -> None:
    # PostGIS can be shared by other schemas and may predate this application.
    pass
