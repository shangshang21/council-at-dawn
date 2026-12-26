"""Strict, execution-independent models for the Stage 4 AI meeting."""

from __future__ import annotations

from decimal import Decimal
from typing import Literal

from pydantic import Field, model_validator

from paper_mvp.canonical import canonical_sha256
from paper_mvp.models import (
    DecisionType,
    OrderSide,
    OrderType,
    StrictFinancialModel,
)


AI_SCHEMA_VERSION = "stage7.1-strict-tool-v1"


class ObservationAction(StrictFinancialModel):
    """A display-only candidate action that can never reach an executor."""

    decision: DecisionType
    status: Literal["NOT_EVALUATED", "REJECTED", "READY"] = "NOT_EVALUATED"
    non_executable: Literal[True] = True


class CandidateProposal(StrictFinancialModel):
    """A structured proposal passed between the three AI roles."""

    symbol: Literal["BTCUSDT", "ETHUSDT"]
    side: OrderSide
    order_type: OrderType
    entry_price: Decimal
    stop_loss: Decimal
    take_profit: Decimal
    leverage: Decimal
    margin_usdt: Decimal
    quantity: Decimal
    valid_hours: int = Field(ge=1, le=24)
    confidence: Decimal = Field(ge=0, le=1)
    reason: str = Field(min_length=1, max_length=1000)


class AnalystOutput(StrictFinancialModel):
    """Role A output: one best opportunity or an explicit HOLD."""

    output_kind: Literal["HOLD", "CANDIDATE"] | None = None
    role: Literal["MARKET_ANALYST"] = "MARKET_ANALYST"
    snapshot_id: str
    state_version: int = Field(ge=0)
    recommendation: Literal["OPEN", "HOLD"]
    best_opportunity: CandidateProposal | None = None
    btc_4h_structure: str = Field(min_length=1, max_length=2000)
    btc_daily_background: str = Field(min_length=1, max_length=2000)
    eth_4h_structure: str = Field(min_length=1, max_length=2000)
    eth_daily_background: str = Field(min_length=1, max_length=2000)
    hold_reason: str | None = None
    missing_conditions: tuple[str, ...] = ()
    closest_action: ObservationAction | None = None

    @model_validator(mode="after")
    def one_opportunity_or_hold(self) -> "AnalystOutput":
        expected_kind = "CANDIDATE" if self.recommendation == "OPEN" else "HOLD"
        if self.output_kind is not None and self.output_kind != expected_kind:
            raise ValueError("output_kind does not match recommendation")
        object.__setattr__(self, "output_kind", expected_kind)
        if self.recommendation == "OPEN" and self.best_opportunity is None:
            raise ValueError("OPEN requires best_opportunity")
        if self.recommendation == "HOLD":
            if self.best_opportunity is not None:
                raise ValueError("HOLD cannot include best_opportunity")
            if not self.hold_reason or self.closest_action is None:
                raise ValueError("HOLD requires hold_reason and closest_action")
        return self


class RiskReviewOutput(StrictFinancialModel):
    """Role B output for the exact proposal produced by role A."""

    output_kind: Literal["REJECT", "CANDIDATE"] | None = None
    role: Literal["RISK_REVIEWER"] = "RISK_REVIEWER"
    snapshot_id: str
    state_version: int = Field(ge=0)
    approved: bool
    risk_flags: tuple[str, ...] = ()
    review_reason: str = Field(min_length=1, max_length=2000)
    reviewed_proposal: CandidateProposal | None = None
    risk_checks: tuple["RiskCheck", ...] = ()

    @model_validator(mode="after")
    def approved_proposal_matches(self) -> "RiskReviewOutput":
        expected_kind = "CANDIDATE" if self.approved else "REJECT"
        if self.output_kind is not None and self.output_kind != expected_kind:
            raise ValueError("output_kind does not match approved")
        object.__setattr__(self, "output_kind", expected_kind)
        if self.approved and self.reviewed_proposal is None:
            raise ValueError("approved review requires reviewed_proposal")
        return self


class RiskCheck(StrictFinancialModel):
    """One auditable deterministic B-side risk check.

    ``source=PROGRAM`` is the only source accepted by the execution boundary;
    model observations remain in the provider-neutral ``model_observations``
    field and cannot change these values.
    """

    check_id: str = Field(min_length=1, max_length=100)
    status: Literal["PASS", "FAIL", "NOT_APPLICABLE", "INVALID_INPUT"]
    calculated_value: Decimal
    configured_limit: Decimal
    unit: str = Field(min_length=1, max_length=40)
    calculation_basis: str = Field(min_length=1, max_length=1000)
    reason_code: str = Field(min_length=1, max_length=100)
    source: Literal["PROGRAM"] = "PROGRAM"
    calculation_version: str = Field(min_length=1, max_length=100)


class DecisionOutput(StrictFinancialModel):
    """The only strict Decision shape emitted by the AI meeting."""

    output_kind: Literal["DECISION"] = "DECISION"
    decision_id: str
    decision: DecisionType
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    side: OrderSide | None = None
    order_type: OrderType | None = None
    entry_price: Decimal | None = None
    stop_loss: Decimal | None = None
    take_profit: Decimal | None = None
    leverage: Decimal | None = None
    margin_usdt: Decimal | None = None
    quantity: Decimal | None = None
    valid_hours: int | None = Field(default=None, ge=1, le=24)
    confidence: Decimal = Field(default=Decimal("0"), ge=0, le=1)
    reason: str = Field(min_length=1, max_length=2000)
    snapshot_id: str
    state_version: int = Field(ge=0)
    hold_reason: str | None = None
    missing_conditions: tuple[str, ...] = ()
    closest_action: ObservationAction | None = None
    non_executable: bool = False
    source: str = Field(min_length=1, max_length=100)
    format_correction_used: bool = False

    @model_validator(mode="after")
    def enforce_action_shape(self) -> "DecisionOutput":
        if self.decision == DecisionType.HOLD:
            if not self.hold_reason:
                raise ValueError("HOLD requires hold_reason")
            if self.closest_action is None or not self.closest_action.non_executable:
                raise ValueError("HOLD requires non-executable closest_action")
            if not self.non_executable:
                raise ValueError("HOLD must be marked non_executable")
            return self

        if self.non_executable:
            raise ValueError("non_executable is reserved for HOLD")
        if self.decision in {DecisionType.OPEN, DecisionType.REPLACE_ORDER}:
            required = (
                self.side,
                self.order_type,
                self.entry_price,
                self.stop_loss,
                self.take_profit,
                self.leverage,
                self.margin_usdt,
                self.quantity,
                self.valid_hours,
            )
            if any(value is None for value in required):
                raise ValueError("OPEN and REPLACE require complete order fields")
        return self


def decision_execution_key(snapshot_id: str, state_version: int) -> str:
    """Stable key for one snapshot/state Decision result."""
    return canonical_sha256(
        {
            "kind": "AI_DECISION",
            "snapshot_id": snapshot_id,
            "state_version": state_version,
        }
    )
