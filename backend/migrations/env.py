from alembic import context
from sqlalchemy import MetaData, create_engine, pool

from app.core.settings import Settings

metadata = MetaData()
database_url = Settings().database_dsn()

if database_url is None:
    raise RuntimeError("Set DATABASE_URL or DATABASE_PASSWORD before running Alembic.")

if context.is_offline_mode():
    context.configure(url=database_url, target_metadata=metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    engine = create_engine(database_url, poolclass=pool.NullPool, hide_parameters=True)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=metadata)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()
