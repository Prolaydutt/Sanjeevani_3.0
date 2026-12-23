from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
import secrets
import time
import uuid
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import (
    clear_auth_cookies,
    create_password_reset_token,
    decode_password_reset_token,
    decode_token,
    get_current_user,
    hash_otp,
    hash_password,
    issue_auth_cookies,
    oauth,
    verify_otp_hash,
    verify_password,
)
from app.db.models import Account, PasswordResetOTP, Session, User
from app.db.session import get_db
from app.schemas.all import (
    AuthResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    ResetPasswordResponse,
    UserOut,
    VerifyOtpRequest,
    VerifyOtpResponse,
)
from app.services.email_service import (
    is_smtp_configured,
    send_google_account_notice_email,
    send_password_reset_otp_email,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])
settings = get_settings()

GENERIC_FORGOT_PASSWORD_MSG = "If an account with that email exists, we have sent a verification code."
GENERIC_OTP_ERROR_MSG = "Invalid or expired verification code."

# In-memory rate limits for forgot-password: 60s per email, 10 per 15min per IP
_email_cooldowns: dict[str, float] = {}
_ip_requests: dict[str, list[float]] = defaultdict(list)


def _is_rate_limited(email: str, client_ip: str) -> bool:
    now = time.monotonic()
    last_sent = _email_cooldowns.get(email)
    if last_sent is not None and (now - last_sent) < 60.0:
        return True

    window = [t for t in _ip_requests[client_ip] if (now - t) < 900.0]
    _ip_requests[client_ip] = window
    if len(window) >= 10:
        return True

    _email_cooldowns[email] = now
    window.append(now)
    return False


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
    if not user or payload.get("ver", 0) != user.token_version:
        raise HTTPException(status_code=401, detail="Session has been revoked.")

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


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
async def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    if settings.app_env != "development" and not is_smtp_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email service is temporarily unavailable.",
        )

    email = payload.email.lower().strip()
    client_ip = request.client.host if request.client else "unknown"

    if _is_rate_limited(email, client_ip):
        return ForgotPasswordResponse(message=GENERIC_FORGOT_PASSWORD_MSG)

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if user is None:
        return ForgotPasswordResponse(message=GENERIC_FORGOT_PASSWORD_MSG)

    if not user.password_hash:
        background_tasks.add_task(
            send_google_account_notice_email,
            to_email=email,
            full_name=user.name,
        )
        return ForgotPasswordResponse(message=GENERIC_FORGOT_PASSWORD_MSG)

    # Invalidate any older unused OTPs for this email
    await db.execute(
        update(PasswordResetOTP)
        .where(PasswordResetOTP.email == email, PasswordResetOTP.used == False)  # noqa: E712
        .values(used=True)
    )

    otp = f"{secrets.randbelow(1_000_000):06d}"
    otp_row = PasswordResetOTP(
        email=email,
        otp_hash=hash_otp(email, otp),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    db.add(otp_row)
    await db.commit()

    background_tasks.add_task(
        send_password_reset_otp_email,
        to_email=email,
        full_name=user.name,
        otp=otp,
        expires_minutes=10,
    )
    return ForgotPasswordResponse(message=GENERIC_FORGOT_PASSWORD_MSG)


@router.post("/verify-otp", response_model=VerifyOtpResponse)
async def verify_otp(payload: VerifyOtpRequest, db: AsyncSession = Depends(get_db)):
    email = payload.email.lower().strip()
    now = datetime.now(timezone.utc)

    result = await db.execute(
        select(PasswordResetOTP)
        .where(PasswordResetOTP.email == email, PasswordResetOTP.used == False)  # noqa: E712
        .order_by(PasswordResetOTP.created_at.desc())
        .limit(1)
    )
    otp_row = result.scalar_one_or_none()

    if not otp_row:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=GENERIC_OTP_ERROR_MSG)

    expires_at = otp_row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at < now or otp_row.attempts >= 5:
        otp_row.used = True
        await db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=GENERIC_OTP_ERROR_MSG)

    if not verify_otp_hash(email, payload.otp, otp_row.otp_hash):
        otp_row.attempts += 1
        if otp_row.attempts >= 5:
            otp_row.used = True
        await db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=GENERIC_OTP_ERROR_MSG)

    user_res = await db.execute(select(User).where(User.email == email))
    user = user_res.scalar_one_or_none()
    if not user or not user.password_hash:
        otp_row.used = True
        await db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=GENERIC_OTP_ERROR_MSG)

    reset_jti = str(uuid.uuid4())
    otp_row.used = True
    otp_row.reset_jti = reset_jti
    otp_row.reset_used = False
    await db.commit()

    reset_token = create_password_reset_token(user.id, reset_jti)
    return VerifyOtpResponse(reset_token=reset_token, expires_in_seconds=600)


@router.post("/reset-password", response_model=ResetPasswordResponse)
async def reset_password(
    payload: ResetPasswordRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    token_payload = decode_password_reset_token(payload.reset_token)
    user_id = str(token_payload["sub"])
    jti = str(token_payload["jti"])

    otp_res = await db.execute(
        select(PasswordResetOTP).where(
            PasswordResetOTP.reset_jti == jti,
            PasswordResetOTP.reset_used == False,  # noqa: E712
        )
    )
    otp_row = otp_res.scalar_one_or_none()
    if not otp_row:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token.")

    user_res = await db.execute(select(User).where(User.id == user_id))
    user = user_res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token.")

    otp_row.reset_used = True
    user.password_hash = hash_password(payload.new_password)
    user.token_version += 1

    await db.execute(
        update(Session).where(Session.user_id == user.id).values(is_active=False)
    )
    await db.commit()

    clear_auth_cookies(response)
    return ResetPasswordResponse(message="Password has been reset successfully. Please sign in.")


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
    else:
        if not user.email_verified:
            user.email_verified = datetime.now(timezone.utc)
        if not user.image and userinfo.get("picture"):
            user.image = userinfo.get("picture")
        if not user.name and userinfo.get("name"):
            user.name = userinfo.get("name")

    acc_res = await db.execute(
        select(Account).where(
            Account.provider == "google",
            Account.provider_account_id == sub,
        )
    )
    if acc_res.scalar_one_or_none() is None:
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
