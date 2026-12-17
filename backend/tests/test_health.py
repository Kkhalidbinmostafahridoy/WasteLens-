from unittest.mock import AsyncMock

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    expected_status = "healthy" if data["database_connected"] else "degraded"
    assert data["status"] == expected_status
    assert data["service"] == "WasteLens"
    assert data["classes"] == ["Cardboard", "Glass", "Metal", "Paper", "Plastic"]
    assert data["confidence_threshold"] == 0.90
    assert "database_connected" in data
    weights = data["ensemble_weights"]
    assert weights["mobilenet"] == 0.3336
    assert weights["densenet"] == 0.3331
    assert weights["resnet"] == 0.3333
    assert "checkpoints" in data
    assert "models_loaded" in data
    assert data["audit_contract_version"] == "2026-08-audit-v1"


def test_documented_system_health_alias_matches_health_contract():
    response = client.get("/api/system/health")
    assert response.status_code == 200
    data = response.json()
    assert "models_loaded" in data
    assert "checkpoints" in data


def test_health_degraded_when_db_ping_fails(monkeypatch):
    monkeypatch.setattr("app.main.check_db_connection", AsyncMock(return_value=False))
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "degraded"
    assert data["database_connected"] is False
    assert data["database"] == "disconnected"


def test_admin_stats_requires_auth():
    response = client.get("/admin/stats")
    assert response.status_code == 401


def test_admin_session_validation_requires_auth():
    response = client.get("/auth/session")
    assert response.status_code == 401


def test_public_analytics_summary_returns_real_aggregates_without_admin_auth():
    response = client.get("/analytics/summary")
    assert response.status_code == 200
    data = response.json()
    assert "total_predictions" in data
    assert "class_distribution" in data
