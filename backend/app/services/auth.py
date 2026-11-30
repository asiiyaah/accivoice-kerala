from functools import lru_cache
from urllib.error import HTTPError, URLError
import json
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

import jwt
from fastapi import HTTPException
from jwt import PyJWKClient
from jwt.exceptions import InvalidTokenError, PyJWKClientError

from app.config import settings

def _supabase_project_url() -> str:
    url = settings.supabase_url
    if not url:
        raise ValueError("Supabase Auth is not configured")
    parsed = urlsplit(url)
    local_http = parsed.hostname in {"localhost", "127.0.0.1", "::1"}
    if (parsed.scheme != "https" and not (parsed.scheme == "http" and local_http)) or not parsed.hostname:
        raise ValueError("Supabase project URL must use HTTPS")
    if parsed.username or parsed.password:
        raise ValueError("Supabase project URL must not contain credentials")
    return url.rstrip("/")


def _supabase_admin_headers() -> dict[str, str]:
    """Build headers for Supabase legacy service-role or current secret keys."""
    key = settings.supabase_service_role_key
    if not key:
        raise ValueError("Supabase service key is not configured")
    headers = {"apikey": key}
    # Current sb_secret keys are API keys, not JWTs; sending one as a bearer
    # token makes Supabase Auth reject the request. Legacy service_role keys
    # are JWTs and remain the Authorization bearer for the Admin API.
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"
    return headers


@lru_cache(maxsize=4)
def _jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(f"{url.rstrip('/')}/auth/v1/.well-known/jwks.json", cache_keys=True)


def validate_supabase_access_token(token: str) -> dict:
    """Verify a Supabase access token's signature, issuer, audience, and expiry."""
    try:
        project_url = _supabase_project_url()
        issuer = f"{project_url}/auth/v1"
        header = jwt.get_unverified_header(token)
        if header.get("alg") == "HS256":
            if not settings.supabase_jwt_secret:
                raise InvalidTokenError("Supabase legacy JWT secret is not configured")
            key = settings.supabase_jwt_secret
            algorithms = ["HS256"]
        else:
            signing_key = _jwks_client(project_url).get_signing_key_from_jwt(token)
            if signing_key.algorithm_name not in {"RS256", "ES256", "ES384", "EdDSA"}:
                raise InvalidTokenError("Unsupported Supabase signing algorithm")
            key = signing_key.key
            algorithms = [signing_key.algorithm_name]
        claims = jwt.decode(
            token,
            key,
            algorithms=algorithms,
            audience="authenticated",
            issuer=issuer,
            options={"require": ["exp", "sub", "iss", "aud"]},
        )
        if not isinstance(claims.get("sub"), str) or not claims["sub"]:
            raise InvalidTokenError("Missing Supabase user identity")
        return claims
    except (InvalidTokenError, PyJWKClientError, ValueError, OSError) as exc:
        raise InvalidTokenError("Invalid Supabase access token") from exc


def create_supabase_auth_user(email: str, password: str, name: str) -> dict:
    """Create staff identity through the server-only Supabase Admin API."""
    if not settings.supabase_service_role_key:
        raise HTTPException(status_code=503, detail="Staff account provisioning is not configured")
    try:
        project_url = _supabase_project_url()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail="Supabase project URL is not configured securely") from exc
    body = json.dumps({
        "email": email,
        "password": password,
        "email_confirm": True,
        "user_metadata": {"name": name},
    }).encode()
    request = Request(
        f"{project_url}/auth/v1/admin/users",
        data=body,
        headers={
            "Content-Type": "application/json",
            **_supabase_admin_headers(),
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=10) as response:
            return json.loads(response.read())
    except HTTPError as exc:
        if exc.code in {400, 422}:
            raise HTTPException(status_code=409, detail="A Supabase account with this email already exists") from exc
        raise HTTPException(status_code=502, detail="Supabase account provisioning failed") from exc
    except (URLError, TimeoutError) as exc:
        raise HTTPException(status_code=502, detail="Supabase account provisioning is unavailable") from exc


def update_supabase_auth_user(auth_user_id: str, **values: object) -> None:
    if not settings.supabase_service_role_key:
        raise HTTPException(status_code=503, detail="Staff account provisioning is not configured")
    try:
        project_url = _supabase_project_url()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail="Supabase project URL is not configured securely") from exc
    body = json.dumps(values).encode()
    request = Request(
        f"{project_url}/auth/v1/admin/users/{auth_user_id}",
        data=body,
        headers={
            "Content-Type": "application/json",
            **_supabase_admin_headers(),
        },
        method="PUT",
    )
    try:
        with urlopen(request, timeout=10):
            return
    except HTTPError as exc:
        if exc.code in {400, 404, 422}:
            raise HTTPException(status_code=409, detail="Unable to update Supabase account") from exc
        raise HTTPException(status_code=502, detail="Supabase account update failed") from exc
    except (URLError, TimeoutError) as exc:
        raise HTTPException(status_code=502, detail="Supabase account service is unavailable") from exc


def find_confirmed_supabase_user(email: str) -> dict | None:
    """Find an existing, email-confirmed Supabase identity for admin linking."""
    if not settings.supabase_service_role_key:
        raise HTTPException(status_code=503, detail="Staff account linking is not configured")
    try:
        project_url = _supabase_project_url()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail="Supabase project URL is not configured securely") from exc
    normalized_email = email.strip().lower()
    per_page = 1000
    page = 1
    matches: list[dict] = []
    while True:
        query = urlencode({"page": page, "per_page": per_page})
        request = Request(
            f"{project_url}/auth/v1/admin/users?{query}",
            headers=_supabase_admin_headers(),
            method="GET",
        )
        try:
            with urlopen(request, timeout=10) as response:
                result = json.loads(response.read())
        except HTTPError as exc:
            raise HTTPException(status_code=502, detail="Supabase staff identity lookup failed") from exc
        except (URLError, TimeoutError) as exc:
            raise HTTPException(status_code=502, detail="Supabase account service is unavailable") from exc
        users = result.get("users", []) if isinstance(result, dict) else []
        if not isinstance(users, list):
            raise HTTPException(status_code=502, detail="Supabase returned an invalid account listing")
        matches.extend(
            user for user in users
            if isinstance(user, dict)
            and str(user.get("email", "")).strip().lower() == normalized_email
            and user.get("email_confirmed_at")
            and user.get("id")
        )
        if len(users) < per_page:
            break
        page += 1
    if len(matches) > 1:
        raise HTTPException(status_code=409, detail="Multiple Supabase identities match this staff email")
    return matches[0] if matches else None
