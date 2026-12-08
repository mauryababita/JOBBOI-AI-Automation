import hashlib
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.password_reset_token import PasswordResetToken
from app.models.user import User
from app.schemas import AuthRegisterRequest, AuthLoginRequest, ForgotPasswordRequest, ResetPasswordRequest, AuthToken
from app.services.rate_limiter import limiter

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def create_access_token(user_id: int):
    expire = datetime.now(timezone.utc) + timedelta(days=1)
    payload = {"sub": str(user_id), "exp": expire}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


async def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid token") from exc

    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


@router.post("/register")
def register(payload: AuthRegisterRequest, db: Session = Depends(get_db)):
    normalized_email = str(payload.email).lower()
    existing = db.query(User).filter(func.lower(User.email) == normalized_email).first()
    if existing:
        raise HTTPException(status_code=400, detail="User already exists")

    user = User(
        name=payload.name,
        email=normalized_email,
        password_hash=pwd_context.hash(payload.password),
        phone=payload.phone,
        location=payload.location,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id)
    return {"success": True, "data": {"token": token, "user": {"id": user.id, "email": user.email, "name": user.name}}, "message": "Registered successfully"}


@router.post("/login")
def login(payload: AuthLoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(func.lower(User.email) == str(payload.email).lower()).first()
    if not user or not pwd_context.verify(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token(user.id)
    return {"success": True, "data": {"token": token, "user": {"id": user.id, "email": user.email, "name": user.name}}, "message": "Logged in successfully"}


@router.post("/forgot-password")
@limiter.limit("5/minute")
def forgot_password(request: Request, payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(func.lower(User.email) == str(payload.email).lower()).first()
    settings = get_settings()
    mail_configured = bool(settings.smtp_host and settings.smtp_from_email)
    data = {"accepted": True, "email_delivery_configured": mail_configured}

    if user:
        now = datetime.now(timezone.utc)
        db.query(PasswordResetToken).filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        ).update({"used_at": now}, synchronize_session=False)

        raw_token = f"{secrets.randbelow(1_000_000):06d}"
        token_record = PasswordResetToken(
            user_id=user.id,
            token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
            expires_at=now + timedelta(minutes=30),
        )
        db.add(token_record)
        db.commit()

        if mail_configured:
            reset_url = f"{settings.frontend_url.rstrip('/')}?reset_code={raw_token}"
            message = EmailMessage()
            message["Subject"] = "Reset your AutoJob Apply password"
            message["From"] = settings.smtp_from_email
            message["To"] = user.email
            message.set_content(
                "We received a request to reset your AutoJob Apply password.\n\n"
                f"Your 6-digit reset code is: {raw_token}\n\n"
                f"Open this link to have the code filled in: {reset_url}\n\n"
                "If you did not request this, you can ignore this email."
            )
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
                server.starttls()
                if settings.smtp_username:
                    server.login(settings.smtp_username, settings.smtp_password)
                server.send_message(message)
        elif settings.debug:
            data["reset_code"] = raw_token

    return {
        "success": True,
        "data": data,
        "message": "If an account exists for that email, password reset instructions have been sent.",
    }


@router.post("/reset-password")
@limiter.limit("10/minute")
def reset_password(request: Request, payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    reset_token = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == token_hash,
        PasswordResetToken.used_at.is_(None),
    ).first()
    if not reset_token:
        raise HTTPException(status_code=400, detail="Password reset link is invalid or has already been used")

    now = datetime.now(timezone.utc)
    expires_at = reset_token.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        reset_token.used_at = now
        db.commit()
        raise HTTPException(status_code=400, detail="Password reset link has expired. Request a new one.")

    user = db.query(User).filter(User.id == reset_token.user_id).first()
    if not user:
        reset_token.used_at = now
        db.commit()
        raise HTTPException(status_code=400, detail="Password reset link is invalid or has already been used")

    user.password_hash = pwd_context.hash(payload.new_password)
    reset_token.used_at = now
    db.commit()
    return {"success": True, "data": {"reset": True}, "message": "Password reset successfully. Log in with your new password."}
