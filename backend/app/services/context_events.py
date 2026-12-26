from datetime import date
from typing import Literal
from uuid import UUID

from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, ConfigDict, Field, model_validator


class ContextEventInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    category: Literal["medication", "illness", "symptom", "activity", "other"]
    title: str = Field(min_length=1, max_length=200)
    start_date: date
    end_date: date | None  # Same day for a one-off event, null while ongoing.
    notes: str = Field(default="", max_length=5000)

    @model_validator(mode="after")
    def check_dates(self):
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("Дата окончания раньше даты начала")
        return self


class ContextEvent(ContextEventInput):
    id: UUID


async def list_context_events(
    db: AsyncIOMotorDatabase, user_id: str, date_from: date | None,
    date_to: date | None, limit: int, offset: int,
) -> list[ContextEvent]:
    # ISO calendar dates preserve the day entered by the patient in every time zone.
    query = {"user_id": user_id}
    if date_to:
        query["start_date"] = {"$lte": date_to.isoformat()}
    if date_from:
        query["$or"] = [{"end_date": None}, {"end_date": {"$gte": date_from.isoformat()}}]

    cursor = db.context_events.find(query).sort([("start_date", -1), ("_id", -1)])
    rows = await cursor.skip(offset).limit(limit).to_list(length=limit)
    return [ContextEvent(id=row["_id"], **row) for row in rows]
