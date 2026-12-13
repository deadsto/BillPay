import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user, get_db
from app.database import mongo_database
from app.models import User
from app.schemas.assistant import AssistantRequest, AssistantResponse
from app.services.financial_agent import answer
from app.security.rate_limit import ai_rate_limit

logger = logging.getLogger("billpay.agent")
router = APIRouter(prefix="/ai", tags=["AI assistant"])


@router.post("/chat", response_model=AssistantResponse, dependencies=[Depends(ai_rate_limit)])
def chat(payload: AssistantRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    response, provider, tools = answer(payload.message, db, user)
    try:
        mongo_database.agent_conversations.insert_one({
            "user_id": user.id, "question": payload.message, "answer": response,
            "provider": provider, "tools_used": tools,
            "created_at": datetime.now(timezone.utc),
        })
    except Exception:
        logger.warning("Conversation history storage unavailable")
    return AssistantResponse(answer=response, provider=provider, tools_used=tools)
