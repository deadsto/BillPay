
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import hashlib
import secrets
import smtplib
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.models.password_reset_token import PasswordResetToken
from app.models.user import User
from app.schemas.auth import (
    ForgotPasswordRequest, ResetPasswordRequest, UserRegister, UserLogin,
    UserResponse, TokenResponse,
)
from app.auth.security import hash_password, verify_password, create_access_token

from app.auth.dependencies import get_current_user
from app.security.rate_limit import auth_rate_limit


router = APIRouter(prefix="/auth", tags=["Authentication"])
RESET_TOKEN_TTL = timedelta(minutes=30)
RESET_MESSAGE = "If an account exists for that email, password reset instructions have been sent."


# Database session dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# User Registration
@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(auth_rate_limit)],
)
def register_user(user_data: UserRegister, db: Session = Depends(get_db)):

    # Check whether email already exists
    existing_user = db.query(User).filter(
        User.email == user_data.email.lower()
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    # Hash password before saving
    new_user = User(
        full_name=user_data.full_name,
        email=user_data.email.lower(),
        hashed_password=hash_password(user_data.password)
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return new_user


# User Login
@router.post("/login", response_model=TokenResponse, dependencies=[Depends(auth_rate_limit)])
def login_user(user_data: UserLogin, db: Session = Depends(get_db)):

    # Find user by email
    user = db.query(User).filter(
        User.email == user_data.email.lower()
    ).first()

    # Verify email and password
    if not user or not verify_password(
        user_data.password,
        user.hashed_password
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Account is inactive"
        )

    # Generate JWT token
    access_token = create_access_token(
        data={
            "sub": str(user.id),
            "email": user.email
        }
    )

    return {
        "access_token": access_token,
        # OAuth bearer is a protocol token type, not a stored password.
        "token_type": "bearer"  # nosec
    }


def _send_reset_email(email: str, reset_url: str) -> None:
    message = EmailMessage()
    message["Subject"] = "Reset your BillPay password"
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = email
    message.set_content(
        "We received a request to reset your BillPay password. "
        f"Use this one-time link within 30 minutes:\n\n{reset_url}\n\n"
        "If you did not request this, you can ignore this email."
    )
    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as smtp:
        smtp.starttls()
        if settings.SMTP_USERNAME:
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD or "")
        smtp.send_message(message)


@router.post("/forgot-password", dependencies=[Depends(auth_rate_limit)])
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    dev_mode = settings.APP_ENV.lower() in {"development", "dev", "local"}
    email_delivery_ready = bool(settings.SMTP_HOST and settings.SMTP_FROM_EMAIL)
    if not dev_mode and not email_delivery_ready:
        raise HTTPException(status_code=503, detail="Password reset email is not configured")

    user = db.query(User).filter(User.email == payload.email.lower()).first()
    result = {"message": RESET_MESSAGE}
    if user is None:
        return result

    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user.id).delete()
    db.add(PasswordResetToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=datetime.now(timezone.utc) + RESET_TOKEN_TTL,
    ))
    db.commit()

    reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/?{urlencode({'reset_token': token})}"
    if dev_mode:
        # Local development has no mail service; expose the link only in this mode.
        result["reset_url"] = reset_url
    else:
        try:
            _send_reset_email(user.email, reset_url)
        except Exception as exc:
            db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == token_hash).delete()
            db.commit()
            raise HTTPException(status_code=503, detail="Unable to send password reset email") from exc
    return result


@router.post("/reset-password", dependencies=[Depends(auth_rate_limit)])
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    record = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == token_hash,
        PasswordResetToken.expires_at > datetime.now(timezone.utc),
    ).first()
    if record is None:
        raise HTTPException(status_code=400, detail="Reset link is invalid or expired")

    user = db.query(User).filter(User.id == record.user_id).first()
    if user is None:
        db.delete(record)
        db.commit()
        raise HTTPException(status_code=400, detail="Reset link is invalid or expired")
    user.hashed_password = hash_password(payload.new_password)
    db.delete(record)
    db.commit()
    return {"message": "Password updated. You can now sign in with your new password."}
# Get currently logged-in user
@router.get("/me", response_model=UserResponse)
def get_my_profile(
    current_user: User = Depends(get_current_user)
):
    return current_user
