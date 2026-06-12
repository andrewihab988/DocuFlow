from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    google_api_key: str
    gemini_model: str = "gemini-2.5-flash"
    app_title: str = "Docuflow AI"
    app_version: str = "1.0.0"


settings = Settings()
