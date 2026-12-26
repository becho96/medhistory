from datetime import date
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.deps import get_profile_user_id
from app.db.mongodb import mongodb
from app.services.context_events import ContextEvent, ContextEventInput, list_context_events

router = APIRouter()


@router.get("")
async def get_events(
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    profile_id: UUID = Depends(get_profile_user_id),
) -> list[ContextEvent]:
    if date_from and date_to and date_from > date_to:
        raise HTTPException(422, "Дата окончания раньше даты начала")
    return await list_context_events(mongodb, str(profile_id), date_from, date_to, limit, offset)


@router.post("", status_code=201)
async def create_event(
    data: ContextEventInput, profile_id: UUID = Depends(get_profile_user_id),
) -> ContextEvent:
    event_id = uuid4()
    await mongodb.context_events.insert_one({
        "_id": str(event_id), "user_id": str(profile_id), **data.model_dump(mode="json"),
    })
    return ContextEvent(id=event_id, **data.model_dump())


@router.put("/{event_id}")
async def edit_event(
    event_id: UUID, data: ContextEventInput, profile_id: UUID = Depends(get_profile_user_id),
) -> ContextEvent:
    result = await mongodb.context_events.update_one(
        {"_id": str(event_id), "user_id": str(profile_id)},
        {"$set": data.model_dump(mode="json")},
    )
    if not result.matched_count:
        raise HTTPException(404, "Событие не найдено")
    return ContextEvent(id=event_id, **data.model_dump())
