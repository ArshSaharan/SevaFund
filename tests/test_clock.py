import datetime

from app.clock import utcnow


def test_the_clock_is_utc_without_a_zone_like_the_dates_in_the_database():
    now = utcnow()
    assert now.tzinfo is None
    assert abs(now.replace(tzinfo=datetime.timezone.utc) - datetime.datetime.now(datetime.timezone.utc)) < datetime.timedelta(seconds=5)
