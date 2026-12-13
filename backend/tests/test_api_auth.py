from contextlib import contextmanager
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from cryptography.fernet import Fernet
from fastapi import HTTPException, Request
from fastapi.routing import APIRoute

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import auth_bff
import main


def make_request(headers: list[tuple[bytes, bytes]] | None = None) -> Request:
    return Request({
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": "/",
        "raw_path": b"/",
        "query_string": b"",
        "headers": headers or [],
        "server": ("testserver", 80),
        "client": ("testclient", 50000),
    })


def has_dependency(dependant, expected) -> bool:
    return dependant.call is expected or any(has_dependency(child, expected) for child in dependant.dependencies)


def test_current_user_rejects_missing_credentials():
    with pytest.raises(HTTPException) as error:
        auth_bff.current_user(make_request())

    assert error.value.status_code == 401
    assert error.value.detail == "AUTH_SESSION_REQUIRED"


def test_current_user_rejects_unknown_bearer_session(monkeypatch):
    @contextmanager
    def empty_database():
        yield SimpleNamespace(execute=lambda *_: SimpleNamespace(fetchone=lambda: None))

    monkeypatch.setattr(auth_bff, "_database", empty_database)
    request = make_request([(b"authorization", b"Bearer invalid-session")])

    with pytest.raises(HTTPException) as error:
        auth_bff.current_user(request)

    assert error.value.status_code == 401
    assert error.value.detail == "AUTH_SESSION_EXPIRED"


def test_current_user_resolves_a_valid_session(monkeypatch):
    row = {"uid": "user-1", "email": "learner@example.com", "display_name": "Learner", "created_at": 4_000_000_000, "token_expires_at": 4_000_000_000}

    @contextmanager
    def session_database():
        yield SimpleNamespace(execute=lambda *_: SimpleNamespace(fetchone=lambda: row))

    monkeypatch.setattr(auth_bff, "_database", session_database)
    request = make_request([(b"authorization", b"Bearer valid-session")])

    assert auth_bff.current_user(request) == {
        "uid": "user-1", "email": "learner@example.com", "displayName": "Learner",
    }


def test_current_user_rejects_revoked_refresh_token(monkeypatch, tmp_path):
    monkeypatch.setattr(auth_bff.bff_settings, "auth_session_db_path", str(tmp_path / "sessions.sqlite"))
    monkeypatch.setattr(auth_bff.bff_settings, "auth_session_encryption_key", Fernet.generate_key().decode())
    user = {"uid": "user-1", "email": "learner@example.com", "displayName": "Learner"}
    token = auth_bff._store_session(user, {"refreshToken": "refresh-token", "idToken": "id-token"})
    with auth_bff._database() as connection:
        row = connection.execute("SELECT token_hash,refresh_token FROM auth_sessions").fetchone()
        assert row["token_hash"] == auth_bff._token_hash(token)
        assert row["token_hash"] != token
        assert row["refresh_token"] != "refresh-token"
        connection.execute("UPDATE auth_sessions SET token_expires_at=0")

    class FakeClient:
        def __init__(self, **_):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *_):
            pass
        def post(self, _url, *, data):
            assert data["refresh_token"] == "refresh-token"
            return SimpleNamespace(status_code=400)

    monkeypatch.setattr(auth_bff, "_api_key", lambda: "test-key")
    monkeypatch.setattr(auth_bff.httpx, "Client", FakeClient)

    with pytest.raises(HTTPException) as error:
        auth_bff.current_user(make_request([(b"authorization", f"Bearer {token}".encode())]))
    assert error.value.status_code == 401
    with auth_bff._database() as connection:
        assert connection.execute("SELECT COUNT(*) FROM auth_sessions").fetchone()[0] == 0


def test_ai_router_applies_session_dependency_to_every_ai_route():
    routes = [route for route in main.ai_router.routes if isinstance(route, APIRoute)]

    assert routes
    assert all(has_dependency(route.dependant, auth_bff.current_user) for route in routes)


def test_learning_routes_also_require_a_session():
    routes = [route for route in main.learning_router.routes if isinstance(route, APIRoute)]

    assert routes
    assert all(has_dependency(route.dependant, auth_bff.current_user) for route in routes)


def test_health_route_remains_public():
    route = next(route for route in main.app.routes if getattr(route, "path", None) == "/api/health")

    assert isinstance(route, APIRoute)
    assert not has_dependency(route.dependant, auth_bff.current_user)

@pytest.mark.parametrize("key", ["", "invalid-key"])
def test_session_creation_requires_a_valid_encryption_key(monkeypatch, tmp_path, key):
    db_path = tmp_path / "sessions.sqlite"
    monkeypatch.setattr(auth_bff.bff_settings, "auth_session_db_path", str(db_path))
    monkeypatch.setattr(auth_bff.bff_settings, "auth_session_encryption_key", key)
    with pytest.raises(HTTPException) as error:
        auth_bff._store_session({"uid": "one", "email": "one@example.org", "displayName": "One"},
                                {"refreshToken": "refresh", "idToken": "id"})
    assert error.value.status_code == 503
    assert error.value.detail == "AUTH_SESSION_NOT_CONFIGURED"
    assert not db_path.exists()
