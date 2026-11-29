"""FastAPI application entry point."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import engine, init_db, verify_postgresql_schema
from app.routes.auth import router as auth_router
from app.routes.admin import districts_router, router as admin_router
from app.routes.analyze import router as analyze_router
from app.routes.hospital import router as hospital_router
from app.routes.incidents import router as incidents_router, tracking_router
from app.routes.response import router as response_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    if engine.dialect.name == "sqlite":
        init_db()
    elif engine.dialect.name == "postgresql":
        verify_postgresql_schema()
    else:
        raise RuntimeError(f"Unsupported database dialect: {engine.dialect.name}")
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(incidents_router)
app.include_router(tracking_router)
app.include_router(response_router)
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(districts_router)
app.include_router(hospital_router)
app.include_router(analyze_router)


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "AcciVoice Kerala API is running"}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "accivoice-backend"}
