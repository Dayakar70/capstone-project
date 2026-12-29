from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.agent.graph import OpsDeskAgent
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.routers import chat, health, kb, metrics, tickets
from app.seed import seed_database


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    Base.metadata.create_all(bind=engine)
    if settings.seed_on_startup:
        with SessionLocal() as db:
            seed_database(db)

    agent = OpsDeskAgent(settings=settings, session_factory=SessionLocal)
    app.state.agent = agent
    try:
        yield
    finally:
        agent.close()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=f"{settings.app_name} API",
        version=settings.app_version,
        description=(
            "Week 12 Team Capstone backend: FastAPI + PostgreSQL + LangGraph agent "
            "with two tools (search_knowledge_base, manage_tickets) and persistent thread memory."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(metrics.router)
    app.include_router(tickets.router)
    app.include_router(kb.router)
    app.include_router(chat.router)

    @app.get("/", tags=["root"])
    def root() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "health": "/api/health",
        }

    return app


app = create_app()
