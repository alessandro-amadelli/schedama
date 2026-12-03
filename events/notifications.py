"""
Notifications sent to the site owner on Telegram, to monitor the use of the site.
"""
import logging
import threading
import urllib.parse
import urllib.request

from django.conf import settings


logger = logging.getLogger(__name__)

TELEGRAM_TIMEOUT = 5  # seconds


def send_telegram_message(text):
    """
    Sends a message to the site owner's Telegram chat, in a background thread.
    It works only in production and only if the bot is configured.
    Returns True if the message has been scheduled.
    """
    if settings.SCHEDAMA_ENVIRONMENT != "PRODUCTION":
        return False
    if not settings.TELEGRAM_TOKEN or not settings.TELEGRAM_CHAT_ID:
        return False

    url = f"https://api.telegram.org/bot{settings.TELEGRAM_TOKEN}/sendMessage"
    data = urllib.parse.urlencode({"chat_id": settings.TELEGRAM_CHAT_ID, "text": text}).encode()

    def send():
        try:
            with urllib.request.urlopen(url, data=data, timeout=TELEGRAM_TIMEOUT):
                pass
        except Exception as e:
            # A failed notification must never affect the user (the token is not logged)
            logger.error("Telegram notification failed: %s %s", type(e).__name__, e)

    threading.Thread(target=send, daemon=True).start()
    return True


def notify_new_event():
    """
    Notifies the site owner that a new event has been created (no event data, for privacy).
    """
    msg = "Nuovo evento creato su schedama!"
    return send_telegram_message(msg)
