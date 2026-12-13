from datetime import datetime, timezone
import hashlib
import re
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user, get_db
from app.config import settings
from app.models import Notification, NotificationDelivery, NotificationPreference, PushDevice, User
from app.services.notifications import encrypt_push_token, preferences_for

router = APIRouter(tags=["Notifications"])


class PreferenceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    bill_reminders: bool
    subscription_alerts: bool
    payment_updates: bool
    savings_milestones: bool
    email_enabled: bool = False
    push_enabled: bool = False
    timezone: str = Field(default="UTC", min_length=1, max_length=64)

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError("timezone must be a valid IANA timezone") from exc
        return value


class PushDeviceRegistration(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expo_push_token: str = Field(min_length=24, max_length=255)
    platform: str = Field(pattern="^(ios|android)$")


def serialize(item: Notification) -> dict:
    return {"id": item.id, "user_id": item.user_id, "title": item.title, "message": item.message,
            "notification_type": item.notification_type, "type": item.notification_type,
            "category": item.category, "related_entity_id": item.related_entity_id,
            "is_read": item.is_read, "created_at": item.created_at, "date": item.created_at,
            "scheduled_at": item.scheduled_at, "sent_at": item.sent_at}


@router.get("/notifications")
def list_notifications(category: str | None = None, unread_only: bool = False,
                       limit: int = Query(default=50, ge=1, le=100), offset: int = Query(default=0, ge=0),
                       db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = db.query(Notification).filter(Notification.user_id == user.id)
    if category:
        if category not in {"bill", "payment", "subscription", "savings"}:
            raise HTTPException(status_code=422, detail="Invalid notification category")
        query = query.filter(Notification.category == category)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    total = query.count()
    rows = query.order_by(Notification.created_at.desc(), Notification.id.desc()).offset(offset).limit(limit).all()
    return {"items": [serialize(row) for row in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/notifications/unread-count")
def unread_count(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    count = db.query(Notification.id).filter(Notification.user_id == user.id, Notification.is_read.is_(False)).count()
    return {"count": count}


@router.patch("/notifications/{notification_id}/read")
def mark_read(notification_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == user.id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    item.is_read = True
    db.commit()
    db.refresh(item)
    return serialize(item)


@router.patch("/notifications/read-all")
def mark_all_read(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    updated = db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read.is_(False)).update(
        {Notification.is_read: True}, synchronize_session=False)
    db.commit()
    return {"updated": updated}


@router.delete("/notifications/{notification_id}", status_code=204)
def delete_notification(notification_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == user.id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    db.delete(item)
    db.commit()


def serialize_preferences(prefs: NotificationPreference) -> dict:
    return {"bill_reminders": prefs.bill_reminders, "subscription_alerts": prefs.subscription_alerts,
            "payment_updates": prefs.payment_updates, "savings_milestones": prefs.savings_milestones,
            "email_enabled": prefs.email_enabled, "push_enabled": prefs.push_enabled,
            "timezone": prefs.timezone, "updated_at": prefs.updated_at}


@router.get("/notification-preferences")
def get_preferences(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    prefs = preferences_for(db, user.id)
    db.commit()
    return serialize_preferences(prefs)


@router.put("/notification-preferences")
def put_preferences(payload: PreferenceUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if payload.email_enabled and not (settings.SMTP_HOST and settings.SMTP_FROM_EMAIL):
        raise HTTPException(status_code=503, detail="Email notifications are not configured by the administrator")
    if payload.push_enabled and not (settings.EXPO_PUSH_ENABLED and settings.PUSH_TOKEN_ENCRYPTION_KEY):
        raise HTTPException(status_code=503, detail="Push notifications are not configured by the administrator")
    prefs = preferences_for(db, user.id)
    for name, value in payload.model_dump().items():
        setattr(prefs, name, value)
    prefs.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(prefs)
    return serialize_preferences(prefs)


@router.post("/push-devices", status_code=201)
def register_push_device(payload: PushDeviceRegistration, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not settings.EXPO_PUSH_ENABLED or not settings.PUSH_TOKEN_ENCRYPTION_KEY:
        raise HTTPException(status_code=503, detail="Push delivery is not configured by the administrator")
    if not re.fullmatch(r"(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]{8,220}\]", payload.expo_push_token):
        raise HTTPException(status_code=422, detail="Invalid Expo push token")
    token_hash = hashlib.sha256(payload.expo_push_token.encode("utf-8")).hexdigest()
    device = db.query(PushDevice).filter(PushDevice.token_hash == token_hash).first()
    if device and device.user_id != user.id:
        raise HTTPException(status_code=409, detail="This device is registered to another account")
    if device is None:
        device = PushDevice(user_id=user.id, token_hash=token_hash,
                            token_ciphertext=encrypt_push_token(payload.expo_push_token), platform=payload.platform)
        db.add(device)
    else:
        device.token_ciphertext = encrypt_push_token(payload.expo_push_token)
        device.platform = payload.platform
        device.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"registered": True, "platform": device.platform, "token_hash": device.token_hash}


@router.delete("/push-devices/{token_hash}", status_code=204)
def unregister_push_device(token_hash: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not re.fullmatch(r"[0-9a-f]{64}", token_hash):
        raise HTTPException(status_code=422, detail="Invalid device reference")
    device = db.query(PushDevice).filter(PushDevice.user_id == user.id, PushDevice.token_hash == token_hash).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Push device not found")
    db.query(NotificationDelivery).filter(NotificationDelivery.user_id == user.id,
        NotificationDelivery.channel == "push", NotificationDelivery.destination_key == token_hash,
        NotificationDelivery.status.in_(["pending", "retry", "blocked"])).update(
            {NotificationDelivery.status: "cancelled"}, synchronize_session=False)
    db.delete(device)
    db.commit()
