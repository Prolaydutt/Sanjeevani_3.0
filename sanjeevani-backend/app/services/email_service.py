from __future__ import annotations

from dataclasses import dataclass
from email.message import EmailMessage
import logging
from pathlib import Path
import aiosmtplib
from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.core.config import get_settings

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "templates" / "email"

_jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


@dataclass(frozen=True)
class SmtpTransportConfig:
    host: str
    port: int
    use_tls: bool
    start_tls: bool
    username: str
    password: str
    from_email: str


def is_smtp_configured() -> bool:
    s = get_settings()
    if s.smtp_host.strip():
        return True
    return bool(s.smtp_user.strip() and s.smtp_pass.strip())


def resolve_smtp_config() -> SmtpTransportConfig:
    s = get_settings()
    host = s.smtp_host.strip()
    user = s.smtp_user.strip()
    password = s.smtp_pass
    from_email = s.from_email.strip() or user or "noreply@sanjeevani.local"

    if not host:
        domain_source = user or from_email
        domain = domain_source.rsplit("@", 1)[-1].lower() if "@" in domain_source else ""
        if domain == "gmail.com":
            host, port, use_tls, start_tls = "smtp.gmail.com", 465, True, False
        elif domain in {"outlook.com", "hotmail.com", "live.com"}:
            host, port, use_tls, start_tls = "smtp.office365.com", 587, False, True
        elif domain == "yahoo.com":
            host, port, use_tls, start_tls = "smtp.mail.yahoo.com", 465, True, False
        else:
            raise ValueError(
                "SMTP_HOST is required when using a custom or non-preset email domain."
            )
    else:
        port = s.smtp_port or (465 if s.smtp_secure else 587)
        if port == 465:
            use_tls, start_tls = True, False
        elif port == 587:
            use_tls, start_tls = False, True
        else:
            use_tls = bool(s.smtp_secure)
            start_tls = False

    return SmtpTransportConfig(
        host=host,
        port=port,
        use_tls=use_tls,
        start_tls=start_tls,
        username=user,
        password=password,
        from_email=from_email,
    )


async def send_email(
    *,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
) -> None:
    cfg = resolve_smtp_config()
    msg = EmailMessage()
    msg["From"] = cfg.from_email
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    send_kwargs: dict[str, object] = {
        "hostname": cfg.host,
        "port": cfg.port,
        "use_tls": cfg.use_tls,
        "start_tls": cfg.start_tls,
        "timeout": 15.0,
    }
    if cfg.username and cfg.password:
        send_kwargs["username"] = cfg.username
        send_kwargs["password"] = cfg.password

    await aiosmtplib.send(msg, **send_kwargs)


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
    if not is_smtp_configured():
        if s.app_env == "development":
            print(f"[DEV ONLY] Password reset OTP for {to_email}: {otp}")
            return
        logger.warning("SMTP is not configured; cannot send password reset email.")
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
    if not is_smtp_configured():
        if s.app_env == "development":
            print(f"[DEV ONLY] Google sign-in notice for {to_email}: use Continue with Google.")
            return
        logger.warning("SMTP is not configured; cannot send Google account notice email.")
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
    if not is_smtp_configured():
        if s.app_env == "development":
            print(f"[DEV ONLY] Complaint {ticket_id} logged for {user_email} ({category_label})")
            return
        logger.warning("SMTP is not configured; skipping complaint confirmation emails.")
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
