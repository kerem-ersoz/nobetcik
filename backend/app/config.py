from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # App
    app_env: str = "development"
    debug: bool = False

    # Database
    database_url: str = "postgresql+asyncpg://nobetcik:nobetcik@localhost:5432/nobetcik"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Azure AD B2C
    b2c_tenant_name: str = ""
    b2c_signin_policy: str = "B2C_1_signin"
    b2c_api_client_id: str = ""
    b2c_graph_client_id: str = ""
    b2c_graph_client_secret: str = ""
    b2c_tenant_id: str = ""
    b2c_extensions_app_id: str = ""

    # Solver
    solver_debug: bool = False
    solver_max_time_seconds: float = 10.0
    solver_num_workers: int = 4

    # KVKK
    current_consent_version: str = "1.0"

    model_config = {"env_file": ".env", "extra": "ignore"}

    @property
    def sync_database_url(self) -> str:
        """Derive sync DB URL from async URL (for Celery workers)."""
        return self.database_url.replace("postgresql+asyncpg://", "postgresql+psycopg2://")


settings = Settings()
