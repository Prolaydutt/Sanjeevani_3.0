from __future__ import annotations

from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware

from app.core.config import get_settings
from app.core.rate_limit import RateLimitMiddleware
from app.db.session import check_db_health
from app.routers import auth, cost, facilities, medicines, news, prescriptions, reports, support, symptoms
from app.schemas.all import HealthStatusResponse
from app.services.email_service import is_smtp_configured
from app.services.genai_pipeline import is_gemini_configured
from app.services.nlp_pipeline import load_nlp_model

logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    load_nlp_model()
    if not is_smtp_configured():
        logger.warning("SMTP is not configured. Password reset and support emails will be unavailable in production.")
    yield


app = FastAPI(
    title="Sanjeevani 2.0 API",
    version="2.0.0",
    description="Decoupled FastAPI backend for Sanjeevani — Generative AI (Gemini 2.5 Flash) & scikit-learn Ayurvedic NLP.",
    lifespan=lifespan,
)

# Needed by Authlib OAuth state storage
app.add_middleware(SessionMiddleware, secret_key=settings.jwt_secret)
app.add_middleware(RateLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(symptoms.router)
app.include_router(reports.router)
app.include_router(prescriptions.router)
app.include_router(medicines.router)
app.include_router(cost.router)
app.include_router(news.router)
app.include_router(facilities.router)
app.include_router(support.router)


@app.get("/api/health", response_model=HealthStatusResponse, tags=["health"])
async def health_check():
    db_ok = await check_db_health()
    _, nlp_ok = load_nlp_model()
    return HealthStatusResponse(
        status="ok",
        db_connected=db_ok,
        nlp_model_loaded=nlp_ok,
        gemini_configured=is_gemini_configured(),
        places_configured=bool(settings.resolved_geoapify_key),
    )
