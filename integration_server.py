"""Loopback-only illustrated PAPER TEST of the archived Stage 7.2 meeting.

This isolated publication candidate includes the original Stage72 meeting
engine and deterministic validation excerpts, synthetic fixtures and a
reduced, initially empty demo ledger. No production history is included. No market feed, API credential, live model or order executor
is loaded/called by the adapter. Static assets are served on the same origin.
"""
from __future__ import annotations

import asyncio
import copy
from contextlib import asynccontextmanager
import sqlite3
import sys
import tempfile
from pathlib import Path
from typing import Any, Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict

ROOT = Path(__file__).resolve().parent
# Use the frozen private source already present on this computer. No network
# fetch, environment secret inspection, or mutable imports from user folders.
sys.path.insert(0, str(ROOT / "backend" / "src"))

from paper_mvp.provider_adapters import FakeProviderAdapter
from paper_mvp.provider_neutral import AgentRequest, ProviderError, StructuredAgentResult
from paper_mvp.stage72_pipeline import ProviderNeutralMeeting
from offline_fixtures import (
    _snapshot, _candidate, _hold, _b_reject, _c_open, _wrapped, _validator,
)

ROLES = {"A": "市场分析员", "B": "风险审查员", "C": "最终裁决员"}
SCENARIOS = {"hold": "仅观察", "reject": "风控拒绝", "timeout": "复核异常"}
Scenario = Literal["hold", "reject", "timeout"]
LIMITATION = "离线固定测试样本 · 原 Stage72 校验核心与独立演示账本 · 无真实模型、行情接口、订单或资金"


class StartBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scenario: Scenario


def market_view(snapshot: Any) -> dict[str, Any]:
    # Sample candidate is BTCUSDT; this is the original fixed snapshot, not
    # the comic's fictional 42 second ETH feed. No fabricated candles.
    m = next(x for x in snapshot.markets if x.symbol == "BTCUSDT")
    candles = [
        {
            "period": period,
            "open": str(c.open),
            "close": str(c.close),
            "high": str(c.high),
            "low": str(c.low),
        }
        for period, c in (("4H", m.last_closed_4h), ("1D", m.last_closed_1d))
    ]
    return {
        "source": "SYNTHETIC",
        "symbol": m.symbol,
        "price": str(m.contract_price),
        "change4h": str(m.indicators.change_4h),
        "change1d": str(m.indicators.change_1d),
        "bid": str(m.best_bid),
        "ask": str(m.best_ask),
        "candles": candles,
        "tradeable": bool(m.tradeable),
        "fixtureTimeMs": snapshot.generated_at_ms,
    }


def response_event(response: StructuredAgentResult) -> tuple[str, str, dict[str, Any]]:
    """Only expose small structured fields, never raw prompts, transport etc."""
    value = response.result
    code = value.result_type
    data: dict[str, Any] = {"pendingValidation": True}
    if code == "A_MARKET_HOLD":
        data["reasonCode"] = value.hold_reason_code
        text = "观察样本：优势未得到确认，登记 HOLD，不提出可执行候选。"
    elif code == "A_MARKET_CANDIDATE":
        data["direction"] = value.direction
        data["symbol"] = value.symbol
        text = f"分析样本提出 {value.symbol} 候选；交由风险复核。"
    elif code == "B_RISK_REJECT":
        data.update(
            reasonCode=value.reason_code,
            calculatedValue=str(value.calculated_value),
            configuredLimit=str(value.configured_limit),
        )
        text = f"复核样本硬拒：损失测算 {value.calculated_value} 超过上限 {value.configured_limit}。"
    elif code == "C_FINAL_OPEN":
        text = "裁决样本仍请求 OPEN；只是测试返回值，等确定性校验，禁止执行。"
    else:
        text = f"收到 {code} 固定测试返回值，等待本地校验。"
    return code, text, data


def database_result(db: Path) -> tuple[int, int, str]:
    # Read back actual isolated SQLite rows. Do not infer fills from status or
    # from a projected animation. Open database explicitly in read-only mode.
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True) as connection:
        orders = connection.execute("SELECT COUNT(*) FROM orders").fetchone()[0]
        fills = connection.execute("SELECT COUNT(*) FROM fills").fetchone()[0]
        row = connection.execute(
            "SELECT balance_usdt FROM virtual_account WHERE singleton=1"
        ).fetchone()
        if row is None:
            raise RuntimeError("virtual account missing")
        return orders, fills, str(row[0])


class MeetingState:
    def __init__(self, delay: float = 1.0):
        self.delay = delay
        self.revision = 0
        self.run_id: str | None = None
        self.scenario: Scenario | None = None
        self.state = "idle"
        self.events: list[dict[str, Any]] = []
        self.market: dict[str, Any] | None = None
        self.result: dict[str, Any] | None = None
        self.task: asyncio.Task[None] | None = None

    def view(self) -> dict[str, Any]:
        return copy.deepcopy({
            "runId": self.run_id,
            "scenario": self.scenario,
            "state": self.state,
            "revision": self.revision,
            "roles": ROLES,
            "events": self.events,
            "market": self.market,
            "result": self.result,
            "mode": "PAPER_TEST",
            "limitation": LIMITATION,
        })

    def emit(self, phase: str, text: str, *, role: str | None = None,
             code: str | None = None, **data: Any) -> None:
        self.events.append({
            "seq": len(self.events) + 1,
            "phase": phase,
            "role": role,
            "text": text,
            "code": code,
            **data,
        })
        self.revision += 1

    def start(self, scenario: Scenario) -> str:
        if self.task is not None and not self.task.done():
            raise HTTPException(409, "已有离线会议正在运行")
        # Only this code sets a run ID, and only this fixed set of fixtures is
        # accepted by the HTTP endpoint. No user data, model config or orders.
        if scenario not in SCENARIOS:
            raise HTTPException(422, "未知离线场景")
        self.run_id = uuid4().hex
        self.scenario = scenario
        self.state = "running"
        self.events = []
        self.market = None
        self.result = None
        self.revision += 1
        self.task = asyncio.create_task(self._run(scenario))
        return self.run_id

    async def pause_for_view(self) -> None:
        # Demo pacing only. It is not simulated backend processing progress.
        if self.delay:
            await asyncio.sleep(self.delay)

    async def _run(self, scenario: Scenario) -> None:
        try:
            await self._execute(scenario)
        except asyncio.CancelledError:
            self.state = "error"
            self.emit("error", "离线会议被中断，未产生可展示的最终结果。", code="CANCELLED")
            raise
        except Exception:
            # Do not surface exception text; tracebacks and file paths may be
            # private. A failed demo must not be depicted as a valid decision.
            self.result = None
            self.state = "error"
            self.emit("error", "离线会议未完成；已停在安全错误状态。", code="MEETING_FAILED")
            # Keep local logs minimal and redacted.
            import logging
            logging.getLogger(__name__).error("offline meeting failed")

    async def _execute(self, scenario: Scenario) -> None:
        fixture = _snapshot(hold=scenario == "hold")
        market = market_view(fixture)
        self.market = market
        self.emit(
            "snapshot",
            "已读入原始固定行情测试快照；两根收盘 K 线，仅用于离线验证。",
            code="SYNTHETIC_SNAPSHOT",
            market=market,
        )

        state = self

        class ObservedFixtureProvider(FakeProviderAdapter):
            async def complete(self, request: AgentRequest) -> StructuredAgentResult:
                role = request.role.upper()
                state.emit(f"{role}_start", f"{ROLES[role]}：原会议引擎开始调用固定测试替身。",
                           role=role, code="FIXTURE_CALL_STARTED",
                           retryIndex=request.retry_index)
                await state.pause_for_view()
                try:
                    response = await super().complete(request)
                except ProviderError as exc:
                    state.emit(f"{role}_error", f"{ROLES[role]}：固定异常替身返回 {exc.code}；交由原引擎安全处理。",
                               role=role, code=exc.code, retryIndex=request.retry_index)
                    await state.pause_for_view()
                    raise
                code, message, details = response_event(response)
                state.emit(f"{role}_result", message, role=role, code=code,
                           retryIndex=request.retry_index, **details)
                await state.pause_for_view()
                return response

        # Fixture construction exactly follows the archived unit tests.
        if scenario == "hold":
            replies = {"A": [_wrapped("A", "submit_market_hold", _hold(fixture), fixture)]}
        else:
            replies = {
                "A": [_wrapped("A", "submit_market_candidate", _candidate(fixture), fixture)],
                "B": (
                    [ProviderError("DEEPSEEK_TIMEOUT")]
                    if scenario == "timeout"
                    else [_wrapped("B", "submit_risk_reject", _b_reject(fixture), fixture)]
                ),
            }
            if scenario == "reject":
                replies["C"] = [_wrapped("C", "submit_final_open", _c_open(fixture), fixture)]
        await self.pause_for_view()
        with tempfile.TemporaryDirectory(prefix="council-test-") as directory:
            folder = Path(directory)
            validator = _validator(folder)
            db = folder / "neutral.sqlite3"
            baseline = database_result(db)
            provider = ObservedFixtureProvider(replies)
            meeting = ProviderNeutralMeeting(provider, validator)
            if scenario == "hold":
                record = await meeting.run_analyst_only(fixture)
            else:
                record = await meeting.run(fixture)
            layers = [layer.model_dump(mode="json") for layer in record.validations]
            for layer in layers:
                self.emit(
                    "validation",
                    f"原引擎 L{layer['layer']}：{layer['status']} · {layer['reason']}",
                    code=layer["reason"],
                    **layer,
                )
                await self.pause_for_view()
            # No validations at all on fixed HOLD / early provider failure.
            # An empty list means the original engine did not produce
            # layer records, not that the four layers passed.
            orders, fills, balance = database_result(db)
            changed = (orders, fills, balance) != baseline
            if orders or fills or record.virtual_order_created or changed:
                # Defense-in-depth, this should be impossible because
                # Stage72 has no executor. Do not display an unsafe result.
                raise RuntimeError("fixture database invariant failed")
            decision = record.decision
            reason = record.reason
            # Result-specific codes come from the source record; for
            # HOLD the engine stores its reason on DecisionOutput.
            if not reason and decision is not None:
                reason = decision.hold_reason or decision.reason
            self.result = {
                "outcome": record.final_outcome,
                "status": record.status,
                "decision": decision.decision.value if decision else None,
                "reason": reason,
                "validation": layers,
                "orders": orders,
                "fills": fills,
                "balance": balance,
                "virtualOrderCreated": record.virtual_order_created,
                "calls": [
                    {"role": call["role_key"], "status": call["request_status"]}
                    for call in record.calls
                ],
                "roles": ROLES,
                "snapshotId": record.snapshot_id,
                "stateVersion": record.state_version,
                "executionCalled": False,
            }
            self.state = "completed"
            self.emit(
                "finished",
                f"会议结案：{record.final_outcome}；SQLite 回读虚拟订单 {orders}、成交 {fills}、余额 {balance} USDT。",
                code=record.final_outcome,
            )


def create_app(*, delay: float = 1.0) -> FastAPI:
    meeting = MeetingState(delay)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        try:
            yield
        finally:
            task = meeting.task
            if task is not None and not task.done():
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.state.meeting = meeting

    @app.middleware("http")
    async def local_only(request: Request, call_next):
        # DNS rebinding mitigation: allow only explicit loopback host names.
        if request.url.hostname not in {"127.0.0.1", "localhost", "::1"}:
            return JSONResponse({"detail": "loopback only"}, status_code=403)
        origin = request.headers.get("origin")
        expected = f"{request.url.scheme}://{request.url.netloc}"
        if origin is not None and origin != expected:
            return JSONResponse({"detail": "same origin only"}, status_code=403)
        if request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse({"detail": "same origin only"}, status_code=403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; "
            "media-src 'self' blob:; object-src 'none'; base-uri 'self'; "
            "frame-ancestors 'none'; form-action 'self'"
        )
        return response

    @app.get("/api/council/status")
    async def status():
        return meeting.view()

    @app.post("/api/council/start", status_code=202)
    async def start(payload: StartBody, request: Request):
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            raise HTTPException(415, "application/json only")
        return {"runId": meeting.start(payload.scenario)}

    @app.get("/", include_in_schema=False)
    async def entry():
        return RedirectResponse("/live.html")

    app.mount("/", StaticFiles(directory=ROOT / "frontend" / "docs", html=True), name="front")
    return app


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(create_app(), host="127.0.0.1", port=4321, access_log=False)
