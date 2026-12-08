from fastapi.testclient import TestClient
from backend.main import create_app


def test_explanation_body_cap():
    with TestClient(create_app()) as client:
        assert client.post("/chat", content=b"x" * 65537).status_code == 413


def test_rate_budget_preserves_health_access():
    with TestClient(create_app()) as client:
        for _ in range(60):
            assert client.post("/chat", json={}).status_code == 422
        assert client.post("/chat", json={}).status_code == 429
        assert client.get("/health").status_code == 200
