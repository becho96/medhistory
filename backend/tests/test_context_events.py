import asyncio
from datetime import date
from unittest.mock import AsyncMock, MagicMock

import pytest
from pydantic import ValidationError

from app.services.context_events import ContextEventInput, list_context_events


@pytest.mark.parametrize("end", [None, "2025-01-10", "2025-01-20"])
def test_calendar_dates_round_trip(end):
    event = ContextEventInput(
        category="activity", title="  Баня  ", start_date="2025-01-10", end_date=end,
    )
    stored = event.model_dump(mode="json")
    assert stored["title"] == "Баня"
    assert stored["start_date"] == "2025-01-10"
    assert stored["end_date"] == end


@pytest.mark.parametrize("title,end", [(" ", None), ("Баня", "2025-01-09")])
def test_reject_invalid_event(title, end):
    with pytest.raises(ValidationError):
        ContextEventInput(category="activity", title=title, start_date="2025-01-10", end_date=end)


def test_overlapping_periods_include_ongoing_events_for_one_profile():
    db = MagicMock()
    cursor = db.context_events.find.return_value.sort.return_value
    cursor.skip.return_value.limit.return_value.to_list = AsyncMock(return_value=[])
    asyncio.run(list_context_events(db, "profile", date(2025, 1, 10), date(2025, 1, 20), 50, 0))
    db.context_events.find.assert_called_once_with({
        "user_id": "profile",
        "start_date": {"$lte": "2025-01-20"},
        "$or": [{"end_date": None}, {"end_date": {"$gte": "2025-01-10"}}],
    })
