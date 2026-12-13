from urllib.parse import parse_qs, urlparse

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api import auth as auth_api
from app.auth.dependencies import get_current_user
from app.database import Base
from app.models import PasswordResetToken, User


def make_auth_client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    app = FastAPI()
    app.include_router(auth_api.router)

    def db_override():
        db = factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[auth_api.get_db] = db_override
    app.dependency_overrides[get_current_user] = lambda: None
    return engine, factory, TestClient(app)


def test_register_login_and_duplicate_email_routes(monkeypatch):
    engine, factory, client = make_auth_client()
    try:
        monkeypatch.setattr(auth_api.settings, "RATE_LIMIT_AUTH_PER_MINUTE", 100)
        registration = {"full_name": "Demo Account", "email": "Demo@Example.test", "password": "Safe-demo-passphrase-42"}
        created = client.post("/auth/register", json=registration)
        assert created.status_code == 201
        assert created.json()["email"] == "demo@example.test"
        duplicate = client.post("/auth/register", json=registration)
        assert duplicate.status_code == 400
        login = client.post("/auth/login", json={"email": "DEMO@example.test", "password": registration["password"]})
        assert login.status_code == 200
        assert login.json()["token_type"] == "bearer"
        assert login.json()["access_token"]
        bad_password = client.post("/auth/login", json={"email": "demo@example.test", "password": "incorrect"})
        assert bad_password.status_code == 401
        with factory() as db:
            user = db.query(User).one()
            assert user.hashed_password != registration["password"]
            assert user.hashed_password.startswith("$argon2")
    finally:
        client.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_password_reset_token_is_one_time_and_only_hash_is_stored(monkeypatch):
    engine, factory, client = make_auth_client()
    try:
        monkeypatch.setattr(auth_api.settings, "RATE_LIMIT_AUTH_PER_MINUTE", 100)
        monkeypatch.setattr(auth_api.settings, "APP_ENV", "development")
        monkeypatch.setattr(auth_api.settings, "FRONTEND_URL", "http://localhost:8081")
        registration = {"full_name": "Reset Demo", "email": "reset@example.test", "password": "Before-reset-passphrase-1"}
        assert client.post("/auth/register", json=registration).status_code == 201
        known = client.post("/auth/forgot-password", json={"email": registration["email"]}).json()
        unknown = client.post("/auth/forgot-password", json={"email": "missing@example.test"}).json()
        assert known["message"] == unknown["message"]
        token = parse_qs(urlparse(known["reset_url"]).query)["reset_token"][0]
        with factory() as db:
            stored = db.query(PasswordResetToken).one()
            assert stored.token_hash != token
            token_hash = stored.token_hash
        reset = client.post("/auth/reset-password", json={"token": token, "new_password": "After-reset-passphrase-2"})
        assert reset.status_code == 200
        assert client.post("/auth/reset-password", json={"token": token, "new_password": "another-password-3"}).status_code == 400
        assert client.post("/auth/login", json={"email": registration["email"], "password": "After-reset-passphrase-2"}).status_code == 200
        with factory() as db:
            assert db.query(PasswordResetToken).filter_by(token_hash=token_hash).count() == 0
    finally:
        client.close()
        Base.metadata.drop_all(engine)
        engine.dispose()
