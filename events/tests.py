from unittest import mock

from django.test import SimpleTestCase, override_settings

from events import notifications


class InstantThread:
    """Runs the thread target immediately, so the message sending can be checked."""

    def __init__(self, target, daemon=None):
        self.target = target

    def start(self):
        self.target()


@mock.patch("events.notifications.threading.Thread", InstantThread)
@mock.patch("events.notifications.urllib.request.urlopen")
class TelegramNotificationTests(SimpleTestCase):

    @override_settings(SCHEDAMA_ENVIRONMENT="TEST", TELEGRAM_TOKEN="123:abc", TELEGRAM_CHAT_ID="42")
    def test_not_sent_outside_production(self, urlopen):
        self.assertFalse(notifications.notify_new_event())
        urlopen.assert_not_called()

    @override_settings(SCHEDAMA_ENVIRONMENT="PRODUCTION", TELEGRAM_TOKEN="", TELEGRAM_CHAT_ID="42")
    def test_not_sent_without_token(self, urlopen):
        self.assertFalse(notifications.notify_new_event())
        urlopen.assert_not_called()

    @override_settings(SCHEDAMA_ENVIRONMENT="PRODUCTION", TELEGRAM_TOKEN="123:abc", TELEGRAM_CHAT_ID="42")
    def test_sent_in_production(self, urlopen):
        self.assertTrue(notifications.notify_new_event())
        url = urlopen.call_args.args[0]
        data = urlopen.call_args.kwargs["data"].decode()
        self.assertEqual(url, "https://api.telegram.org/bot123:abc/sendMessage")
        self.assertIn("chat_id=42", data)
        self.assertIn("text=Nuovo+evento+creato+su+schedama", data)

    @override_settings(SCHEDAMA_ENVIRONMENT="PRODUCTION", TELEGRAM_TOKEN="123:abc", TELEGRAM_CHAT_ID="42")
    def test_telegram_error_is_ignored(self, urlopen):
        urlopen.side_effect = OSError("network down")
        with self.assertLogs("events.notifications", level="ERROR"):
            self.assertTrue(notifications.notify_new_event())
