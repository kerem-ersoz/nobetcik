"""Notification service — email and web push for schedule events."""

import logging
from dataclasses import dataclass

from app.config import settings

logger = logging.getLogger(__name__)


@dataclass
class NotificationPayload:
    recipient_email: str
    recipient_name: str
    subject: str
    body_text: str
    body_html: str


async def send_email(payload: NotificationPayload) -> bool:
    """
    Send an email notification.

    In production, this should use Azure Communication Services or SendGrid.
    In development, it logs the email instead.
    """
    if settings.app_env == "development":
        logger.info(
            "DEV email: to=%s subject=%s",
            payload.recipient_email,
            payload.subject,
        )
        return True

    # Production: integrate with Azure Communication Services
    # from azure.communication.email import EmailClient
    # client = EmailClient.from_connection_string(settings.email_connection_string)
    # message = { ... }
    # poller = client.begin_send(message)
    # result = poller.result()
    logger.warning("Email sending not configured for production — skipping")
    return False


async def notify_schedule_published(
    org_name: str,
    period: str,
    doctors: list[dict[str, str]],
) -> int:
    """Notify all affected doctors that a schedule was published."""
    sent = 0
    for doc in doctors:
        email = doc.get("email")
        name = doc.get("name", "Doktor")
        if not email:
            continue

        payload = NotificationPayload(
            recipient_email=email,
            recipient_name=name,
            subject=f"Nobetçik — {period} Nöbet Çizelgesi Yayınlandı",
            body_text=(
                f"Merhaba {name},\n\n"
                f"{org_name} kurumunun {period} dönemi nöbet çizelgesi yayınlanmıştır.\n"
                f"Çizelgeyi görüntülemek için Nobetçik uygulamasına giriş yapın.\n\n"
                f"— Nobetçik"
            ),
            body_html=(
                f"<p>Merhaba {name},</p>"
                f"<p><strong>{org_name}</strong> kurumunun <strong>{period}</strong> "
                f"dönemi nöbet çizelgesi yayınlanmıştır.</p>"
                f"<p>Çizelgeyi görüntülemek için Nobetçik uygulamasına giriş yapın.</p>"
                f"<p>— Nobetçik</p>"
            ),
        )
        success = await send_email(payload)
        if success:
            sent += 1

    logger.info("Sent %d/%d publish notifications for %s", sent, len(doctors), period)
    return sent


async def notify_shift_change(
    doctor_email: str,
    doctor_name: str,
    org_name: str,
    change_description: str,
) -> bool:
    """Notify a doctor of a shift change affecting them."""
    payload = NotificationPayload(
        recipient_email=doctor_email,
        recipient_name=doctor_name,
        subject=f"Nobetçik — Nöbet Değişikliği",
        body_text=(
            f"Merhaba {doctor_name},\n\n"
            f"{org_name} kurumunuzda nöbetinizle ilgili bir değişiklik yapılmıştır:\n"
            f"{change_description}\n\n"
            f"Detaylar için Nobetçik uygulamasına giriş yapın.\n\n"
            f"— Nobetçik"
        ),
        body_html=(
            f"<p>Merhaba {doctor_name},</p>"
            f"<p><strong>{org_name}</strong> kurumunuzda nöbetinizle ilgili bir değişiklik yapılmıştır:</p>"
            f"<p>{change_description}</p>"
            f"<p>Detaylar için Nobetçik uygulamasına giriş yapın.</p>"
            f"<p>— Nobetçik</p>"
        ),
    )
    return await send_email(payload)
