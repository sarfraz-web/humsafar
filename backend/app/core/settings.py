from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    app_environment: Literal["development", "test", "production"] = "development"
    allowed_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    database_url: SecretStr | None = None
    database_host: str = "127.0.0.1"
    database_port: int = 5432
    database_name: str = "chalsaath"
    database_user: str = "chalsaath"
    database_password: SecretStr | None = None
    redis_url: SecretStr | None = None

    razorpay_key_id: str | None = None
    razorpay_key_secret: SecretStr | None = None
    razorpay_webhook_secret: SecretStr | None = None
    hyperverge_app_id: str | None = None
    hyperverge_app_key: SecretStr | None = None
    hyperverge_webhook_secret: SecretStr | None = None
    google_maps_server_key: SecretStr | None = None

    def database_dsn(self) -> URL | None:
        if self.database_url and self.database_url.get_secret_value():
            return make_url(self.database_url.get_secret_value())
        if not self.database_password or not self.database_password.get_secret_value():
            return None
        return URL.create(
            "postgresql+psycopg",
            username=self.database_user,
            password=self.database_password.get_secret_value(),
            host=self.database_host,
            port=self.database_port,
            database=self.database_name,
        )
