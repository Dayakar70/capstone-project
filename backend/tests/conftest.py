import os

import pytest
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["LLM_PROVIDER"] = "demo"
os.environ["CHECKPOINTER_BACKEND"] = "memory"
os.environ["SEED_ON_STARTUP"] = "true"

from app.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.agent.graph import OpsDeskAgent  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed_database  # noqa: E402


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)

    with TestClient(app) as test_client:
        app.state.agent = OpsDeskAgent(settings=get_settings(), session_factory=SessionLocal)
        yield test_client
        app.state.agent.close()
