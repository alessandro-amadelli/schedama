import json
from unittest import mock

from django.test import SimpleTestCase, override_settings

from events import notifications, views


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


def sample_event(**extra):
    event = {
        "item_id": "abc123", "item_type": "event", "admin_key": "key", "author": "Ale", "title": "Cena",
        "description": "", "has_location": False, "location": "", "has_parking": False, "parking": "",
        "dates": ["2027-01-16T20:00", "2027-01-17T19:30"], "duration": 120, "participants": [],
        "event_theme": "", "settings": {"add_participant": True, "edit_participant": True, "remove_participant": True},
        "private_event": False,
    }
    event.update(extra)
    return event


@mock.patch("events.views.update_event_in_db")
@mock.patch("events.views.get_event_data")
class ConfirmDateViewTests(SimpleTestCase):

    def post(self, **data):
        payload = {"item_id": "abc123", "admin_key": "key"}
        payload.update(data)
        return self.client.post("/confirm-date/", data=json.dumps(payload), content_type="application/json").json()

    def test_confirm_date(self, get_event_data, update_event_in_db):
        get_event_data.return_value = sample_event()
        self.assertEqual(self.post(date="2027-01-17T19:30")["status"], "OK")
        update_event_in_db.assert_called_once_with("abc123", "event", {"confirmed_date": "2027-01-17T19:30"})

    def test_undo_confirmation(self, get_event_data, update_event_in_db):
        get_event_data.return_value = sample_event(confirmed_date="2027-01-17T19:30")
        self.assertEqual(self.post(date="")["status"], "OK")
        update_event_in_db.assert_called_once_with("abc123", "event", remove_fields=["confirmed_date"])

    def test_wrong_admin_key(self, get_event_data, update_event_in_db):
        get_event_data.return_value = sample_event()
        self.assertEqual(self.post(admin_key="wrong", date="2027-01-17T19:30")["status"], "ERROR")
        update_event_in_db.assert_not_called()

    def test_date_not_in_event_dates(self, get_event_data, update_event_in_db):
        get_event_data.return_value = sample_event()
        self.assertEqual(self.post(date="2027-02-01T20:00")["status"], "ERROR")
        update_event_in_db.assert_not_called()

    def test_cancelled_event(self, get_event_data, update_event_in_db):
        get_event_data.return_value = sample_event(is_cancelled=True)
        self.assertEqual(self.post(date="2027-01-17T19:30")["status"], "ERROR")
        update_event_in_db.assert_not_called()


class ConfirmedDateRulesTests(SimpleTestCase):

    def test_confirmed_date_ignored_when_cancelled_or_missing(self):
        self.assertEqual(views.get_confirmed_date(sample_event(confirmed_date="2027-01-16T20:00")), "2027-01-16T20:00")
        self.assertEqual(views.get_confirmed_date(sample_event(confirmed_date="2027-01-16T20:00", is_cancelled=True)), "")
        self.assertEqual(views.get_confirmed_date(sample_event(confirmed_date="2027-03-01T20:00")), "")
        self.assertEqual(views.get_confirmed_date(sample_event()), "")

    def test_confirmation_removed_when_date_is_deleted(self):
        is_valid, event = views.validate_event(sample_event(confirmed_date="2027-01-16T20:00", dates=["2027-01-17T19:30"]))
        self.assertTrue(is_valid)
        self.assertNotIn("confirmed_date", event)

    def test_confirmation_kept_when_date_is_still_present(self):
        is_valid, event = views.validate_event(sample_event(confirmed_date="2027-01-17T19:30"))
        self.assertTrue(is_valid)
        self.assertEqual(event["confirmed_date"], "2027-01-17T19:30")
