from __future__ import annotations

from datetime import datetime, timedelta, timezone
import os
import re
import sys
import types
from pathlib import Path

import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Ensure required env vars exist before importing app modules
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-for-pytest-suite-only-32chars")
os.environ.setdefault("APP_ENV", "production")
os.environ.setdefault("RESEND_API_KEY", "re_test_key_for_pytest")
os.environ.setdefault("FROM_EMAIL", "noreply@sanjeevani.health")
os.environ.setdefault("SUPPORT_EMAIL", "support@sanjeevani.health")

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

# Allow auth/support tests to run outside Docker even if optional AI/RSS packages are absent
try:
    from google import genai as _genai  # noqa: F401
except ImportError:
    google_pkg = sys.modules.setdefault("google", types.ModuleType("google"))
    genai_mod = types.ModuleType("google.genai")
    genai_mod.types = types.SimpleNamespace(Part=object, GenerateContentConfig=object, Tool=object, GoogleSearch=object)
    google_pkg.genai = genai_mod
    sys.modules["google.genai"] = genai_mod

try:
    import feedparser as _feedparser  # noqa: F401
except ImportError:
    sys.modules["feedparser"] = types.ModuleType("feedparser")

from app.core.rate_limit import reset_rate_limiter  # noqa: E402
from app.db.models import Base, PasswordResetOTP, User  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.routers import auth as auth_router  # noqa: E402
from app.routers import support as support_router  # noqa: E402
from app.services import email_service  # noqa: E402


@pytest_asyncio.fixture
async def test_session_maker(tmp_path):
    db_file = tmp_path / "test_sanjeevani.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_file}", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def _override_get_db():
        async with maker() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    yield maker
    app.dependency_overrides.clear()
    await engine.dispose()


@pytest.fixture
def sent_emails(monkeypatch):
    captured: list[dict[str, str]] = []

    async def _fake_send_email(*, to_email: str, subject: str, html_body: str, text_body: str) -> None:
        captured.append(
            {
                "to_email": to_email,
                "subject": subject,
                "html_body": html_body,
                "text_body": text_body,
            }
        )

    monkeypatch.setattr(email_service, "send_email", _fake_send_email)
    return captured


@pytest.fixture(autouse=True)
def reset_rate_limits():
    reset_rate_limiter()
    auth_router._email_cooldowns.clear()
    auth_router._ip_requests.clear()
    support_router._user_complaints.clear()
    yield


def _extract_otp(text_body: str) -> str:
    m = re.search(r"\b(\d{6})\b", text_body)
    assert m, f"6-digit OTP not found in email text: {text_body}"
    return m.group(1)


def test_successful_password_reset_and_session_revocation(test_session_maker, sent_emails):
    with TestClient(app) as client:
        # 1. Register user and capture old session cookies
        reg = client.post(
            "/api/auth/register",
            json={"name": "Aarav Sharma", "email": "aarav@example.com", "password": "OldPassword123!"},
        )
        assert reg.status_code == 201
        old_cookies = dict(client.cookies)

        # Old session works before reset
        assert client.get("/api/auth/me").status_code == 200

        # 2. Request OTP
        fp = client.post("/api/auth/forgot-password", json={"email": "aarav@example.com"})
        assert fp.status_code == 200
        assert len(sent_emails) == 1
        assert "Hi Aarav," in sent_emails[0]["text_body"]
        otp = _extract_otp(sent_emails[0]["text_body"])

        # 3. Verify OTP -> get reset token
        vo = client.post("/api/auth/verify-otp", json={"email": "aarav@example.com", "otp": otp})
        assert vo.status_code == 200
        reset_token = vo.json()["reset_token"]

        # 4. Reset token MUST NOT work as an access token
        me_with_reset = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {reset_token}"},
            cookies={},
        )
        assert me_with_reset.status_code == 401

        # 5. Reset password
        rp = client.post(
            "/api/auth/reset-password",
            json={"reset_token": reset_token, "new_password": "NewPassword456!"},
        )
        assert rp.status_code == 200

        # 6. Reset token is single-use
        rp_reuse = client.post(
            "/api/auth/reset-password",
            json={"reset_token": reset_token, "new_password": "AnotherPassword789!"},
        )
        assert rp_reuse.status_code == 400

        # 7. Old session cookies (access & refresh) are revoked
        client.cookies.update(old_cookies)
        assert client.get("/api/auth/me").status_code == 401
        assert client.post("/api/auth/refresh").status_code == 401

        # 8. Old password fails, new password succeeds
        assert client.post("/api/auth/login", json={"email": "aarav@example.com", "password": "OldPassword123!"}).status_code == 401
        assert client.post("/api/auth/login", json={"email": "aarav@example.com", "password": "NewPassword456!"}).status_code == 200


@pytest.mark.asyncio
async def test_expired_otp_rejected(test_session_maker, sent_emails):
    with TestClient(app) as client:
        client.post("/api/auth/register", json={"name": "Meera", "email": "meera@example.com", "password": "Password123!"})
        client.post("/api/auth/forgot-password", json={"email": "meera@example.com"})
        otp = _extract_otp(sent_emails[0]["text_body"])

        async with test_session_maker() as session:
            row = (await session.execute(select(PasswordResetOTP))).scalar_one()
            row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            await session.commit()

        vo = client.post("/api/auth/verify-otp", json={"email": "meera@example.com", "otp": otp})
        assert vo.status_code == 400
        assert vo.json()["detail"] == "Invalid or expired verification code."


def test_wrong_otp_five_times_invalidates_code(test_session_maker, sent_emails):
    with TestClient(app) as client:
        client.post("/api/auth/register", json={"name": "Kiran", "email": "kiran@example.com", "password": "Password123!"})
        client.post("/api/auth/forgot-password", json={"email": "kiran@example.com"})
        correct_otp = _extract_otp(sent_emails[0]["text_body"])
        wrong_otp = "000000" if correct_otp != "000000" else "999999"

        for _ in range(5):
            r = client.post("/api/auth/verify-otp", json={"email": "kiran@example.com", "otp": wrong_otp})
            assert r.status_code == 400

        # Even the correct OTP must now fail
        r6 = client.post("/api/auth/verify-otp", json={"email": "kiran@example.com", "otp": correct_otp})
        assert r6.status_code == 400


def test_reused_otp_rejected(test_session_maker, sent_emails):
    with TestClient(app) as client:
        client.post("/api/auth/register", json={"name": "Riya", "email": "riya@example.com", "password": "Password123!"})
        client.post("/api/auth/forgot-password", json={"email": "riya@example.com"})
        otp = _extract_otp(sent_emails[0]["text_body"])

        assert client.post("/api/auth/verify-otp", json={"email": "riya@example.com", "otp": otp}).status_code == 200
        assert client.post("/api/auth/verify-otp", json={"email": "riya@example.com", "otp": otp}).status_code == 400


def test_unknown_email_gives_identical_response(test_session_maker, sent_emails):
    with TestClient(app) as client:
        client.post("/api/auth/register", json={"name": "Dev", "email": "known@example.com", "password": "Password123!"})
        r_known = client.post("/api/auth/forgot-password", json={"email": "known@example.com"})
        r_unknown = client.post("/api/auth/forgot-password", json={"email": "unknown@example.com"})

        assert r_known.status_code == r_unknown.status_code == 200
        assert r_known.json() == r_unknown.json()
        assert len(sent_emails) == 1


@pytest.mark.asyncio
async def test_google_only_account_receives_google_notice(test_session_maker, sent_emails):
    async with test_session_maker() as session:
        session.add(User(name="Google User", email="guser@example.com", password_hash=None))
        await session.commit()

    with TestClient(app) as client:
        r = client.post("/api/auth/forgot-password", json={"email": "guser@example.com"})
        assert r.status_code == 200
        assert r.json()["message"] == "If an account with that email exists, we have sent a verification code."
        assert len(sent_emails) == 1
        assert "Continue with Google" in sent_emails[0]["text_body"]


def test_resend_cooldown(test_session_maker, sent_emails):
    with TestClient(app) as client:
        client.post("/api/auth/register", json={"name": "Neha", "email": "neha@example.com", "password": "Password123!"})
        r1 = client.post("/api/auth/forgot-password", json={"email": "neha@example.com"})
        r2 = client.post("/api/auth/forgot-password", json={"email": "neha@example.com"})

        assert r1.status_code == r2.status_code == 200
        assert r1.json() == r2.json()
        assert len(sent_emails) == 1


def test_complaint_email_authenticated_and_escaped(test_session_maker, sent_emails):
    with TestClient(app) as client:
        unauth = client.post(
            "/api/support/complaint",
            json={"category": "bug_report", "description": "Unauthenticated test complaint."},
        )
        assert unauth.status_code == 401

        client.post("/api/auth/register", json={"name": "Vikram", "email": "vikram@example.com", "password": "Password123!"})
        res = client.post(
            "/api/support/complaint",
            json={"category": "bug_report", "description": "<script>alert('xss')</script> Report page issue."},
        )
        assert res.status_code == 200
        assert len(sent_emails) == 2
        assert sent_emails[0]["to_email"] == "vikram@example.com"
        assert sent_emails[1]["to_email"] == "support@sanjeevani.health"
        assert "<script>" not in sent_emails[0]["html_body"]
        assert "&lt;script&gt;" in sent_emails[0]["html_body"]


@pytest.mark.asyncio
async def test_resend_https_api_used_when_configured(monkeypatch):
    from app.core import config as cfg_mod
    called = {}

    class _FakeResp:
        def raise_for_status(self):
            return None

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, json, headers):
            called["url"] = url
            called["json"] = json
            called["headers"] = headers
            return _FakeResp()

    monkeypatch.setenv("RESEND_API_KEY", "re_test_key_123")
    cfg_mod.get_settings.cache_clear()
    monkeypatch.setattr(email_service.httpx, "AsyncClient", _FakeClient)

    try:
        await email_service.send_email(
            to_email="user@example.com",
            subject="Test Resend",
            html_body="<p>Hi</p>",
            text_body="Hi",
        )
        assert called["url"] == "https://api.resend.com/emails"
        assert called["json"]["to"] == ["user@example.com"]
        assert called["headers"]["Authorization"] == "Bearer re_test_key_123"
    finally:
        monkeypatch.delenv("RESEND_API_KEY", raising=False)
        cfg_mod.get_settings.cache_clear()


def test_fastapi_rate_limit_middleware_blocks_bursts(test_session_maker):
    with TestClient(app) as client:
        for i in range(10):
            r = client.post(
                "/api/auth/forgot-password",
                json={"email": f"ratelimit{i}@example.com"},
                headers={"X-Forwarded-For": "203.0.113.55"},
            )
            assert r.status_code == 200
        blocked = client.post(
            "/api/auth/forgot-password",
            json={"email": "ratelimit11@example.com"},
            headers={"X-Forwarded-For": "203.0.113.55"},
        )
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
