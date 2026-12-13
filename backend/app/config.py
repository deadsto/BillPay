
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    DATABASE_URL: str
    MONGODB_URL: str
    MONGODB_DATABASE: str
    REDIS_URL: str
    RABBITMQ_URL: str

    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str
    ACCESS_TOKEN_EXPIRE_MINUTES: int

    APP_ENV: str = "production"
    FRONTEND_URL: str = "http://localhost:8081"
    CORS_ORIGINS: str = "http://localhost:8081,http://127.0.0.1:8081,http://localhost:19006,http://127.0.0.1:19006"
    RATE_LIMIT_AUTH_PER_MINUTE: int = Field(default=20, ge=1, le=600)
    RATE_LIMIT_AI_PER_MINUTE: int = Field(default=30, ge=1, le=600)
    OPENAI_API_KEY: str | None = None
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    OPENAI_MODEL: str = "gpt-4o-mini"
    PAYMENT_PROVIDER: str = "manual"
    PAYMENT_CURRENCY: str = "INR"
    RAZORPAY_KEY_ID: str | None = None
    RAZORPAY_KEY_SECRET: str | None = None
    RAZORPAY_WEBHOOK_SECRET: str | None = None
    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USERNAME: str | None = None
    SMTP_PASSWORD: str | None = None
    SMTP_FROM_EMAIL: str | None = None
    NOTIFICATION_SCAN_INTERVAL_SECONDS: int = 300
    PUSH_TOKEN_ENCRYPTION_KEY: str | None = None
    EXPO_PUSH_ENABLED: bool = False
    EXPO_ACCESS_TOKEN: str | None = None

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore"
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


settings = Settings()
