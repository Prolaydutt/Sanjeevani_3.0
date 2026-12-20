from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import (
    clear_auth_cookies,
    decode_token,
    get_current_user,
    hash_password,
    issue_auth_cookies,
    oauth,
    verify_password,
)
from app.db.models import Account, User
from app.db.session import get_db
from app.schemas.all import AuthResponse, LoginRequest, RegisterRequest, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])
settings = get_settings()


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, response: Response, db: AsyncSession = Depends(get_db)):
    email = payload.email.lower().strip()
    try:
        existing = await db.execute(select(User).where(User.email == email))
        if existing.scalar_one_or_none():
            raise HTTPException(status_code=409, detail="An account with this email already exists.")

        user = User(name=payload.name.strip(), email=email, password_hash=hash_password(payload.password))
        db.add(user)
        await db.commit()
        await db.refresh(user)
    except HTTPException:
        raise
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=503, detail=f"PostgreSQL unavailable: {exc.__class__.__name__}")

    issue_auth_cookies(response, user)
    return AuthResponse(
        user=UserOut(id=user.id, name=user.name, email=user.email, image=user.image),
        message="Account created successfully.",
    )


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    email = payload.email.lower().strip()
    try:
        result = await db.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail="PostgreSQL database is unreachable.")

    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    issue_auth_cookies(response, user)
    return AuthResponse(
        user=UserOut(id=user.id, name=user.name, email=user.email, image=user.image),
        message="Signed in successfully.",
    )


@router.post("/refresh", response_model=AuthResponse)
async def refresh_session(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    refresh_token = request.cookies.get("sanjeevani_refresh")
    if not refresh_token:
        raise HTTPException(status_code=401, detail="Missing refresh token.")

    payload = decode_token(refresh_token, expected_type="refresh")
    result = await db.execute(select(User).where(User.id == payload.get("sub")))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User not found.")

    issue_auth_cookies(response, user)
    return AuthResponse(
        user=UserOut(id=user.id, name=user.name, email=user.email, image=user.image),
        message="Session refreshed.",
    )


@router.post("/logout")
async def logout(response: Response):
    clear_auth_cookies(response)
    return {"message": "Signed out."}


@router.get("/me", response_model=UserOut)
async def me(current_user: User = Depends(get_current_user)):
    return UserOut(
        id=current_user.id,
        name=current_user.name,
        email=current_user.email,
        image=current_user.image,
    )


@router.get("/google/login")
async def google_login(request: Request):
    google_client = oauth.create_client("google")
    if not google_client:
        raise HTTPException(status_code=501, detail="Google OAuth is not configured on backend.")
    return await google_client.authorize_redirect(request, settings.google_redirect_uri)


@router.get("/google/callback")
async def google_callback(request: Request, db: AsyncSession = Depends(get_db)):
    google_client = oauth.create_client("google")
    if not google_client:
        raise HTTPException(status_code=501, detail="Google OAuth is not configured on backend.")

    token = await google_client.authorize_access_token(request)
    userinfo = token.get("userinfo") or {}
    email = str(userinfo.get("email", "")).lower().strip()
    sub = str(userinfo.get("sub", ""))
    if not email or not sub:
        raise HTTPException(status_code=400, detail="Google profile missing email or subject.")

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user:
        user = User(
            name=userinfo.get("name"),
            email=email,
            email_verified=datetime.now(timezone.utc),
            image=userinfo.get("picture"),
        )
        db.add(user)
        await db.flush()
        db.add(
            Account(
                user_id=user.id,
                type="oauth",
                provider="google",
                provider_account_id=sub,
                access_token=token.get("access_token"),
                refresh_token=token.get("refresh_token"),
                id_token=token.get("id_token"),
            )
        )
        await db.commit()
        await db.refresh(user)

    redirect = RedirectResponse(url=f"{settings.frontend_url}/dashboard", status_code=302)
    issue_auth_cookies(redirect, user)
    return redirect
