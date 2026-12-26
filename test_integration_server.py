"""HTTP and invariants of the standalone PAPER TEST integration."""
from __future__ import annotations

import asyncio
import socket
from decimal import Decimal

import httpx
import pytest

import integration_server
from integration_server import create_app

BASE = "http://127.0.0.1:4321"


@pytest.fixture(autouse=True)
def forbid_external_connections(monkeypatch):
    # ASGI HTTP requires no socket connection. In this fixture, ANY attempted
    # TCP connection is a bug, including a request to a private account API,
    # market endpoint or provider.
    def forbidden(*args, **kwargs):
        raise AssertionError("offline meeting attempted a socket connection")
    monkeypatch.setattr(socket.socket, "connect", forbidden)
    monkeypatch.setattr(socket.socket, "connect_ex", forbidden)
    monkeypatch.setattr(socket, "create_connection", forbidden)
    monkeypatch.setattr(socket, "getaddrinfo", forbidden)


def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=BASE)


async def wait_complete(app, http):
    # The original pipeline executes in a real task; never replace the
    # returned result or pretend there was a layer record.
    await asyncio.wait_for(app.state.meeting.task, timeout=10)
    return (await http.get("/api/council/status")).json()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("scenario", "phases", "codes", "outcome", "call_roles", "layers"),
    [
        ("hold", ["snapshot", "A_start", "A_result", "finished"],
         ["SYNTHETIC_SNAPSHOT", "FIXTURE_CALL_STARTED", "A_MARKET_HOLD", "HOLD"],
         "HOLD", ["A"], []),
        ("reject", ["snapshot", "A_start", "A_result", "B_start", "B_result",
                    "C_start", "C_result", "validation", "validation", "validation",
                    "validation", "finished"],
         ["SYNTHETIC_SNAPSHOT", "FIXTURE_CALL_STARTED", "A_MARKET_CANDIDATE",
          "FIXTURE_CALL_STARTED", "B_RISK_REJECT", "FIXTURE_CALL_STARTED",
          "C_FINAL_OPEN", "SCHEMA_VALID", "STATE_ACTION_VALID",
          "RISK_REVIEW_REJECTED", "PREFLIGHT_READY", "REJECTED"],
         "REJECTED", ["A", "B", "C"],
         ["READY", "READY", "REJECTED", "READY"]),
        ("timeout", ["snapshot", "A_start", "A_result", "B_start", "B_error", "finished"],
         ["SYNTHETIC_SNAPSHOT", "FIXTURE_CALL_STARTED", "A_MARKET_CANDIDATE",
          "FIXTURE_CALL_STARTED", "DEEPSEEK_TIMEOUT", "HOLD"],
         "HOLD", ["A", "B"], []),
    ],
)
async def test_original_engine_events_and_db(scenario, phases, codes, outcome, call_roles, layers):
    app = create_app(delay=0.01)
    async with client(app) as http:
        idle = (await http.get("/api/council/status")).json()
        assert idle["state"] == "idle" and idle["market"] is None and idle["result"] is None
        start = await http.post("/api/council/start", json={"scenario": scenario}, headers={"Origin": BASE})
        assert start.status_code == 202
        # Real running state observable before the original meeting finishes.
        running = (await http.get("/api/council/status")).json()
        assert running["state"] == "running"
        assert running["result"] is None
        assert running["runId"] == start.json()["runId"]
        # Even a same-origin client cannot run two meetings concurrently.
        busy = await http.post("/api/council/start", json={"scenario": "hold"})
        assert busy.status_code == 409
        final = await wait_complete(app, http)
        assert final["mode"] == "PAPER_TEST"
        assert final["state"] == "completed" and final["scenario"] == scenario
        assert final["revision"] > running["revision"] > idle["revision"]
        assert final["runId"] == running["runId"]
        events = final["events"]
        assert [e["seq"] for e in events] == list(range(1, len(events) + 1))
        assert [e["phase"] for e in events] == phases
        assert [e["code"] for e in events] == codes
        assert all(e["pendingValidation"] for e in events if e["phase"].endswith("_result"))
        assert final["market"]["source"] == "SYNTHETIC"
        assert final["market"]["symbol"] == "BTCUSDT"
        assert final["market"]["price"] == "95000"
        assert Decimal(final["market"]["bid"]) < Decimal(final["market"]["ask"])
        assert [c["period"] for c in final["market"]["candles"]] == ["4H", "1D"]
        assert final["market"]["tradeable"] is (scenario != "hold")
        r = final["result"]
        assert r["outcome"] == outcome
        assert r["decision"] == "HOLD"
        assert r["orders"] == r["fills"] == 0
        assert Decimal(r["balance"]) == Decimal(200)
        assert r["virtualOrderCreated"] is False and r["executionCalled"] is False
        assert [c["role"] for c in r["calls"]] == call_roles
        assert [v["status"] for v in r["validation"]] == layers
        if scenario == "reject":
            assert r["reason"] == "RISK_REVIEW_REJECTED"
        if scenario == "timeout":
            assert r["reason"] == "B_FAILED:DEEPSEEK_TIMEOUT"
            assert r["calls"][-1]["status"] == "DEEPSEEK_TIMEOUT"
        assert not any(key in str(final) for key in ["reasoning_content", "arguments_hash", "api_key"])


@pytest.mark.asyncio
async def test_repeated_run_clears_prior_events_and_result():
    app = create_app(delay=0.01)
    async with client(app) as http:
        first = (await http.post("/api/council/start", json={"scenario": "reject"})).json()
        old = await wait_complete(app, http)
        second = (await http.post("/api/council/start", json={"scenario": "hold"})).json()
        assert first["runId"] != second["runId"]
        current = (await http.get("/api/council/status")).json()
        assert current["result"] is None
        assert current["revision"] > old["revision"]
        new = await wait_complete(app, http)
        assert new["runId"] == second["runId"]
        assert new["events"][0]["seq"] == 1
        assert new["result"]["calls"] == [{"role": "A", "status": "COMPLETED"}]


@pytest.mark.asyncio
async def test_local_same_origin_fixed_input_and_no_order_api():
    app = create_app(delay=0)
    async with client(app) as http:
        assert (await http.get("/")).status_code == 307
        assert (await http.get("/")).headers["location"] == "/live.html"
        assert (await http.get("/api/council/status", headers={"host": "evil.invalid"})).status_code == 403
        assert (await http.post("/api/council/start", json={"scenario": "hold"}, headers={"origin": "https://evil.invalid"})).status_code == 403
        assert (await http.get("/api/council/status", headers={"sec-fetch-site": "cross-site"})).status_code == 403
        assert (await http.post("/api/council/start", json={"scenario": "live"})).status_code == 422
        assert (await http.post("/api/council/start", json={"scenario": "hold", "exchange": "real"})).status_code == 422
        assert (await http.post("/api/order", json={"order": "BUY"})).status_code in (404, 405)
        result = await http.get("/api/council/status")
        assert result.json()["state"] == "idle"
        assert "connect-src 'self'" in result.headers["Content-Security-Policy"]
        assert result.headers["Cache-Control"] == "no-store"


@pytest.mark.asyncio
async def test_internal_failure_never_published_as_a_decision(monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("private example exception")
    monkeypatch.setattr(integration_server, "_snapshot", fail)
    app = create_app(delay=0)
    async with client(app) as http:
        assert (await http.post("/api/council/start", json={"scenario": "hold"})).status_code == 202
        error = await wait_complete(app, http)
        assert error["state"] == "error"
        assert error["result"] is None
        assert error["events"][-1]["phase"] == "error"
        assert "private example exception" not in str(error)
