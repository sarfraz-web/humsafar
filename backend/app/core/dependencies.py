import sqlite3
from dataclasses import dataclass
from datetime import datetime

from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from app.core.settings import Settings


@dataclass
class ServiceDependencies:
    database: Engine | None
    redis: Redis | None

    @classmethod
    def open(cls, settings: Settings) -> "ServiceDependencies":
        redis_url = settings.redis_url.get_secret_value() if settings.redis_url else ""
        redis = (
            Redis.from_url(redis_url, socket_connect_timeout=1, socket_timeout=1)
            if redis_url
            else None
        )
        database_url = settings.database_dsn()
        if database_url and database_url.get_backend_name() == "sqlite":
            if settings.app_environment == "production":
                raise ValueError("SQLite is restricted to development.")
            from sqlalchemy import event

            sqlite3.register_adapter(datetime, lambda value: value.isoformat())
            sqlite3.register_converter("TIMESTAMPTZ", lambda b: datetime.fromisoformat(b.decode()))

            database = create_engine(
                database_url,
                hide_parameters=True,
                connect_args={
                    "check_same_thread": False,
                    "detect_types": sqlite3.PARSE_DECLTYPES,
                    "timeout": 8,
                },
            )

            @event.listens_for(database, "connect")
            def enable_integrity(connection, _):
                connection.execute("PRAGMA foreign_keys=ON")

            return cls(database, None)
        database = (
            create_engine(
                database_url,
                pool_pre_ping=True,
                pool_timeout=2,
                hide_parameters=True,
                connect_args={"connect_timeout": 2, "options": "-c statement_timeout=2000"},
            )
            if database_url
            else None
        )
        return cls(database, redis)

    def postgres_ready(self) -> bool:
        if self.database is None:
            return False
        try:
            with self.database.connect() as connection:
                return bool(connection.scalar(text("SELECT PostGIS_Lib_Version()")))
        except SQLAlchemyError:
            return False

    def redis_ready(self) -> bool:
        if self.redis is None:
            return False
        try:
            return bool(self.redis.ping())
        except RedisError:
            return False

    def close(self) -> None:
        if self.database is not None:
            self.database.dispose()
        if self.redis is not None:
            self.redis.close()
