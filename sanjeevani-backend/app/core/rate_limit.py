from __future__ import annotations

from collections import defaultdict
import os
import time
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

SENSITIVE_PATHS = {
    "/api/auth/forgot-password",
    "/api/auth/verify-otp",
    "/api/auth/reset-password",
    "/api/support/complaint",
}

_sensitive_hits: dict[str, list[float]] = defaultdict(list)
_general_hits: dict[str, list[float]] = defaultdict(list)


def reset_rate_limiter() -> None:
    _sensitive_hits.clear()
    _general_hits.clear()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Per-IP sliding-window rate limiter replacing Nginx limits for direct Render deploys."""

    async def dispatch(self, request: Request, call_next):
        if os.environ.get("DISABLE_RATE_LIMIT") == "1":
            return await call_next(request)

        path = request.url.path
        if not path.startswith("/api/") or path == "/api/health":
            return await call_next(request)

        ip = _client_ip(request)
        now = time.monotonic()

        if path in SENSITIVE_PATHS:
            bucket = [t for t in _sensitive_hits[ip] if (now - t) < 60.0]
            _sensitive_hits[ip] = bucket
            if len(bucket) >= 10:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please try again later."},
                    headers={"Retry-After": "60"},
                )
            bucket.append(now)
        else:
            bucket = [t for t in _general_hits[ip] if (now - t) < 60.0]
            _general_hits[ip] = bucket
            if len(bucket) >= 120:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please try again later."},
                    headers={"Retry-After": "60"},
                )
            bucket.append(now)

        return await call_next(request)
