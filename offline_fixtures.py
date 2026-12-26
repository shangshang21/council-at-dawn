"""Offline fixtures excerpted from the original Stage72 unit test.
A fresh, reduced SQLite ledger is created only for this demonstration and
never contains real data, orders or trades. No execution functions exist.
"""
from __future__ import annotations
import sqlite3
from decimal import Decimal
from pathlib import Path
from paper_mvp.ai_pipeline import AIDecisionOrchestrator
from paper_mvp.models import RunMode, TradingState
from paper_mvp.offline_smoke import fixed_bundle
from paper_mvp.provider_adapters import metadata_for_fake
from paper_mvp.provider_config import PROVIDER_NEUTRAL_CONFIG_VERSION, ROLE_PROVIDER_CONFIG
from paper_mvp.provider_neutral import AMarketCandidate, AMarketHold, BRiskReject, CFinalOpen, StructuredAgentResult
from paper_mvp.snapshot import build_snapshot

def _snapshot(*, hold: bool = False):
    bundle = fixed_bundle()
    if hold:
        bundle = bundle.model_copy(
            update={
                "symbols": tuple(
                    item.model_copy(
                        update={
                            "tradeable": False,
                            "untradeable_reasons": ("FIXED_HOLD",),
                        }
                    )
                    for item in bundle.symbols
                )
            }
        )
    return build_snapshot(
        bundle,
        experiment_id="stage7.2-test-hold" if hold else "stage7.2-test-candidate",
        state=TradingState.FLAT,
        state_version=0,
        run_mode=RunMode.TEST,
    )


def _candidate(snapshot):
    return AMarketCandidate(
        result_type="A_MARKET_CANDIDATE",
        schema_version=PROVIDER_NEUTRAL_CONFIG_VERSION,
        snapshot_id=snapshot.snapshot_id,
        state_version=snapshot.state_version,
        symbol="BTCUSDT",
        direction="LONG",
        entry_type="LIMIT",
        entry_price=Decimal("95000.10"),
        stop_loss=Decimal("94050"),
        take_profit=Decimal("96500"),
        leverage=Decimal("1"),
        margin_usdt=Decimal("95.0001"),
        quantity=Decimal("0.001"),
        notional=Decimal("95.0001"),
        valid_hours=24,
        confidence=Decimal("0.8"),
        reason="fixed candidate",
        market_summary="fixed structure",
        evidence=("4h structure", "daily background"),
    )


def _hold(snapshot):
    return AMarketHold(
        result_type="A_MARKET_HOLD",
        schema_version=PROVIDER_NEUTRAL_CONFIG_VERSION,
        snapshot_id=snapshot.snapshot_id,
        state_version=snapshot.state_version,
        hold_reason_code="NO_CLEAR_EDGE",
        missing_conditions=("confirmed edge",),
        closest_action={"decision": "OPEN", "status": "OBSERVE_ONLY", "non_executable": True},
        market_summary="fixed hold",
    )


def _b_reject(snapshot):
    return BRiskReject(
        result_type="B_RISK_REJECT",
        schema_version=PROVIDER_NEUTRAL_CONFIG_VERSION,
        snapshot_id=snapshot.snapshot_id,
        state_version=snapshot.state_version,
        hard_risk_failure=True,
        risk_flags=("MAX_LOSS",),
        review_reason="hard risk rule failed",
        reason_code="MAX_LOSS",
        calculated_value=Decimal("5"),
        configured_limit=Decimal("4"),
        calculation_basis="worst-case stop loss plus fees and slippage",
    )


def _c_open(snapshot):
    candidate = _candidate(snapshot)
    return CFinalOpen(
        result_type="C_FINAL_OPEN",
        schema_version=PROVIDER_NEUTRAL_CONFIG_VERSION,
        snapshot_id=snapshot.snapshot_id,
        state_version=snapshot.state_version,
        symbol=candidate.symbol,
        direction=candidate.direction,
        entry_type=candidate.entry_type,
        entry_price=candidate.entry_price,
        stop_loss=candidate.stop_loss,
        take_profit=candidate.take_profit,
        leverage=candidate.leverage,
        margin_usdt=candidate.margin_usdt,
        quantity=candidate.quantity,
        valid_hours=candidate.valid_hours,
        confidence=candidate.confidence,
        reason="final open",
    )


def _wrapped(role: str, name: str, payload: object, snapshot) -> StructuredAgentResult:
    return StructuredAgentResult(
        result=payload,  # type: ignore[arg-type]
        metadata=metadata_for_fake(
            role=role,
            model=ROLE_PROVIDER_CONFIG[role].model,
            tool_name=name,
            arguments=payload.model_dump(mode="json"),  # type: ignore[union-attr]
        ),
    )


def _validator(tmp_path: Path)->AIDecisionOrchestrator:
    db=tmp_path/"neutral.sqlite3"
    # No fields to submit an order, no execution code, no external account.
    # Read back the initialized synthetic balance rather than an asserted
    # return value; empty tables make unexpected mutation detectable.
    with sqlite3.connect(db) as conn:
        conn.executescript("""
          CREATE TABLE orders (id INTEGER PRIMARY KEY);
          CREATE TABLE fills (id INTEGER PRIMARY KEY);
          CREATE TABLE virtual_account (singleton INTEGER PRIMARY KEY, balance_usdt TEXT);
          INSERT INTO virtual_account VALUES (1,'200');
        """)
    return AIDecisionOrchestrator(state_reader=lambda:(TradingState.FLAT,0))
