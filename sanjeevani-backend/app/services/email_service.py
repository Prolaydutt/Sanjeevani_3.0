from __future__ import annotations

from email.message import EmailMessage
import logging
from pathlib import Path
import aiosmtplib
import httpx
from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.core.config import get_settings

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "templates" / "email"
RESEND_API_URL = "https://api.resend.com/emails"

_jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


def is_email_configured() -> bool:
    s = get_settings()
    if s.resend_api_key.strip():
        return True
    if s.app_env == "development" and s.smtp_host.strip():
        return True
    return False


# Backwards-compatible alias used by auth/support routers and lifespan
is_smtp_configured = is_email_configured


async def _send_via_resend(
    *,
    api_key: str,
    from_email: str,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
) -> None:
    payload = {
        "from": from_email,
        "to": [to_email],
        "subject": subject,
        "html": html_body,
        "text": text_body,
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(RESEND_API_URL, json=payload, headers=headers)
        resp.raise_for_status()


async def _send_via_mailpit(
    *,
    host: str,
    port: int,
    use_tls: bool,
    from_email: str,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
) -> None:
    msg = EmailMessage()
    msg["From"] = from_email
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    await aiosmtplib.send(
        msg,
        hostname=host,
        port=port,
        use_tls=use_tls,
        start_tls=False,
        timeout=15.0,
    )


async def send_email(
    *,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
) -> None:
    s = get_settings()
    from_email = s.from_email.strip() or "Sanjeevani <noreply@sanjeevani.local>"
    resend_key = s.resend_api_key.strip()

    if resend_key:
        await _send_via_resend(
            api_key=resend_key,
            from_email=from_email,
            to_email=to_email,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
        )
        return

    if s.app_env == "development" and s.smtp_host.strip():
        await _send_via_mailpit(
            host=s.smtp_host.strip(),
            port=s.smtp_port or 1025,
            use_tls=bool(s.smtp_secure),
            from_email=from_email,
            to_email=to_email,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
        )
        return

    raise RuntimeError("Email provider not configured (set RESEND_API_KEY, or Mailpit in development).")


def _first_name(full_name: str | None) -> str:
    if not full_name or not full_name.strip():
        return "there"
    return full_name.strip().split()[0]


async def send_password_reset_otp_email(
    *,
    to_email: str,
    full_name: str | None,
    otp: str,
    expires_minutes: int = 10,
) -> None:
    s = get_settings()
    if not is_email_configured():
        if s.app_env == "development":
            print(f"[DEV ONLY] Password reset OTP for {to_email}: {otp}")
            return
        logger.warning("Email provider is not configured; cannot send password reset email.")
        return

    ctx = {
        "first_name": _first_name(full_name),
        "otp": otp,
        "expires_minutes": expires_minutes,
        "is_google_account": False,
    }
    html_body = _jinja_env.get_template("otp.html").render(**ctx)
    text_body = _jinja_env.get_template("otp.txt").render(**ctx)
    await send_email(
        to_email=to_email,
        subject="Sanjeevani — Your Password Reset Verification Code",
        html_body=html_body,
        text_body=text_body,
    )


async def send_google_account_notice_email(
    *,
    to_email: str,
    full_name: str | None,
) -> None:
    s = get_settings()
    if not is_email_configured():
        if s.app_env == "development":
            print(f"[DEV ONLY] Google sign-in notice for {to_email}: use Continue with Google.")
            return
        logger.warning("Email provider is not configured; cannot send Google account notice email.")
        return

    ctx = {
        "first_name": _first_name(full_name),
        "otp": "",
        "expires_minutes": 10,
        "is_google_account": True,
    }
    html_body = _jinja_env.get_template("otp.html").render(**ctx)
    text_body = _jinja_env.get_template("otp.txt").render(**ctx)
    await send_email(
        to_email=to_email,
        subject="Sanjeevani — Sign In with Google",
        html_body=html_body,
        text_body=text_body,
    )


async def send_complaint_emails(
    *,
    user_email: str,
    user_name: str | None,
    category_label: str,
    description: str,
    ticket_id: str,
) -> None:
    s = get_settings()
    if not is_email_configured():
        if s.app_env == "development":
            print(f"[DEV ONLY] Complaint {ticket_id} logged for {user_email} ({category_label})")
            return
        logger.warning("Email provider is not configured; skipping complaint confirmation emails.")
        return

    ctx = {
        "first_name": _first_name(user_name),
        "user_email": user_email,
        "category_label": category_label,
        "description": description,
        "ticket_id": ticket_id,
    }
    html_body = _jinja_env.get_template("complaint.html").render(**ctx)
    text_body = _jinja_env.get_template("complaint.txt").render(**ctx)

    await send_email(
        to_email=user_email,
        subject=f"Sanjeevani Support — Confirmation ({ticket_id})",
        html_body=html_body,
        text_body=text_body,
    )

    support_addr = s.support_email.strip()
    if support_addr and support_addr.lower() != user_email.lower():
        await send_email(
            to_email=support_addr,
            subject=f"[Sanjeevani Support Copy] {category_label} ({ticket_id})",
            html_body=html_body,
            text_body=text_body,
        )
