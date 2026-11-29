from datetime import datetime, timedelta, timezone

import jwt
import pytest
from jwt.exceptions import InvalidTokenError

import app.services.auth as auth_service


@pytest.fixture
def configured_verifier(monkeypatch):
    monkeypatch.setattr(auth_service.settings, "supabase_url", "https://project.example")
    monkeypatch.setattr(auth_service.settings, "supabase_jwt_secret", "test-only-supabase-jwt-secret-with-32-bytes")


def token(**claims):
    now = datetime.now(timezone.utc)
    values = {
        "sub": "123e4567-e89b-12d3-a456-426614174000",
        "iss": "https://project.example/auth/v1",
        "aud": "authenticated",
        "iat": now,
        "exp": now + timedelta(minutes=5),
        "email": "reporter@example.com",
    }
    values.update(claims)
    return jwt.encode(values, "test-only-supabase-jwt-secret-with-32-bytes", algorithm="HS256")


def test_supabase_access_token_checks_signature_issuer_audience_and_expiry(configured_verifier):
    verified = auth_service.validate_supabase_access_token(token())
    assert verified["sub"] == "123e4567-e89b-12d3-a456-426614174000"
    assert verified["email"] == "reporter@example.com"
    for invalid in (
        token(iss="https://attacker.example/auth/v1"),
        token(aud="unauthenticated"),
        token(exp=datetime.now(timezone.utc) - timedelta(minutes=1)),
    ):
        with pytest.raises(InvalidTokenError):
            auth_service.validate_supabase_access_token(invalid)


def test_invalid_supabase_signature_is_rejected(configured_verifier):
    malformed = jwt.encode(
        {
            "sub": "123e4567-e89b-12d3-a456-426614174000",
            "iss": "https://project.example/auth/v1",
            "aud": "authenticated",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
        },
        "wrong-signing-key-with-32-bytes-at-least",
        algorithm="HS256",
    )
    with pytest.raises(InvalidTokenError):
        auth_service.validate_supabase_access_token(malformed)


def test_legacy_hs256_requires_explicit_backend_secret(configured_verifier, monkeypatch):
    monkeypatch.setattr(auth_service.settings, "supabase_jwt_secret", None)
    legacy = jwt.encode(
        {
            "sub": "123e4567-e89b-12d3-a456-426614174000",
            "iss": "https://project.example/auth/v1",
            "aud": "authenticated",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
        },
        "legacy-secret-that-is-kept-backend-only-long-enough",
        algorithm="HS256",
    )
    with pytest.raises(InvalidTokenError):
        auth_service.validate_supabase_access_token(legacy)
