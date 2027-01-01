from urllib.parse import quote_plus
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_ENV: str = "production"
    APP_DEBUG: bool = False
    ALLOWED_ORIGINS_STR: str = "http://localhost:3000,http://localhost:8000,http://localhost:5173"
    RATE_LIMIT_STORAGE_URI: str = "memory://"
    TRUST_PROXY_HEADERS: bool = False

    @property
    def ALLOWED_ORIGINS(self) -> list[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS_STR.split(",")]

    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_NAME: str = "byob_pos"
    DB_USER: str = "postgres"
    DB_PASSWORD: str = ""

    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    @field_validator("JWT_SECRET_KEY")
    @classmethod
    def reject_insecure_secret(cls, v: str) -> str:
        insecure_defaults = {
            "change-me-secret-key-32-chars-minimum-token",
            "secret",
            "changeme",
        }
        if v.strip().lower() in {s.lower() for s in insecure_defaults}:
            raise ValueError(
                "JWT_SECRET_KEY is set to an insecure default. "
                "Set a strong, random secret in your .env file."
            )
        if len(v) < 32:
            raise ValueError(
                "JWT_SECRET_KEY must be at least 32 characters long."
            )
        return v

    OVH_S3_ENDPOINT_URL: str = ""
    OVH_S3_BASE_URL: str = ""
    OVH_S3_ACCESS_KEY: str = ""
    OVH_S3_SECRET_KEY: str = ""
    OVH_S3_BUCKET_NAME: str = ""
    OVH_S3_REGION: str = "gra"
    OVH_S3_KEY_PREFIX: str = ""

    RBAC_SEED_ON_STARTUP: bool = True
    LOOKUPS_SEED_ON_STARTUP: bool = True
    SUPER_ADMIN_SEED_ON_STARTUP: bool = True
    SUPER_ADMIN_NAME: str = "Super Admin"
    SUPER_ADMIN_EMAIL: str = ""
    SUPER_ADMIN_PASSWORD: str = ""

    APP_TIMEZONE: str = "Asia/Colombo"
    BUSINESS_DAY_AUTO_CLOSE_ENABLED: bool = True
    BUSINESS_DAY_AUTO_CLOSE_HOUR: int = Field(default=6, ge=0, le=23)

    INVOICE_AUDIT_LOG_PATH: str = "logs/invoice-audit.jsonl"
    INVOICE_AUDIT_MAX_BYTES: int = Field(default=10 * 1024 * 1024, ge=1)
    INVOICE_AUDIT_BACKUPS: int = Field(default=30, ge=1)
    INVOICE_AUDIT_POLL_SECONDS: float = Field(default=5.0, gt=0)

    WHATSAPP_ENABLED: bool = False
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_WHATSAPP_FROM: str = ""
    TWILIO_WEBHOOK_URL: str = ""

    TEXTLK_API_TOKEN: str = ""
    TEXTLK_SENDER_ID: str = ""
    TEXTLK_API_URL: str = "https://app.text.lk/api/v3/sms/send"
    TEXTLK_BALANCE_URL: str = "https://app.text.lk/api/v3/balance"
    SETTINGS_ENCRYPTION_KEY: str = ""

    @property
    def DATABASE_URL(self) -> str:
        safe_user = quote_plus(self.DB_USER)
        safe_password = quote_plus(self.DB_PASSWORD)
        return f"postgresql+psycopg://{safe_user}:{safe_password}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"

settings = Settings()
