"""Offline demo excerpt: deterministic original validation layers only."""
from __future__ import annotations
import time
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field
from paper_mvp.ai_models import AnalystOutput, DecisionOutput, RiskReviewOutput
from paper_mvp.execution_plan import CanonicalExecutionPlan, validate_canonical_execution_plan
from paper_mvp.feasibility import validate_feasibility_proposal
from paper_mvp.models import DecisionType, FeasibilityDomain, MarketSnapshot
from paper_mvp.snapshot import validate_analytical_snapshot_window

class ValidationLayerResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    layer: int = Field(ge=1, le=4)
    status: str
    reason: str


class AIDecisionOrchestrator:
    """Read-only validation interface for the offline demonstration."""
    def __init__(self, *, state_reader, clock_ms=None, enforce_snapshot_window=False,
                 snapshot_max_freshness_ms=30_000):
        self.state_reader=state_reader
        self.clock_ms=clock_ms or (lambda:time.time_ns()//1_000_000)
        self.enforce_snapshot_window=enforce_snapshot_window
        self.snapshot_max_freshness_ms=snapshot_max_freshness_ms

    def _is_stale(self, snapshot: MarketSnapshot) -> bool:
        state, version = self.state_reader()
        return state != snapshot.state or version != snapshot.state_version


    @staticmethod
    def _same_snapshot(snapshot: MarketSnapshot, output: BaseModel) -> bool:
        return (
            getattr(output, "snapshot_id", None) == snapshot.snapshot_id
            and getattr(output, "state_version", None) == snapshot.state_version
        )


    def _validate(
        self,
        snapshot: MarketSnapshot,
        analyst: AnalystOutput,
        reviewer: RiskReviewOutput,
        decision: DecisionOutput,
        *,
        execution_plan: CanonicalExecutionPlan | None = None,
    ) -> tuple[ValidationLayerResult, ...]:
        layer1 = ValidationLayerResult(layer=1, status="READY", reason="SCHEMA_VALID")
        if decision.decision == DecisionType.HOLD:
            layer2 = self._layer2(snapshot, decision)
            layer3 = ValidationLayerResult(layer=3, status="READY", reason="NOT_APPLICABLE_HOLD")
            layer4 = ValidationLayerResult(
                layer=4,
                status="READY",
                reason="NOT_APPLICABLE_NO_EXECUTION",
            )
            return (layer1, layer2, layer3, layer4)

        layer2 = self._layer2(snapshot, decision)
        layer3 = self._layer3(
            snapshot, analyst, reviewer, decision, execution_plan=execution_plan
        )
        layer4 = self._layer4(snapshot)
        return (layer1, layer2, layer3, layer4)


    @staticmethod
    def _layer2(
        snapshot: MarketSnapshot, decision: DecisionOutput
    ) -> ValidationLayerResult:
        allowed = {DecisionType(value) for value in snapshot.allowed_actions}
        if decision.decision not in allowed:
            return ValidationLayerResult(
                layer=2,
                status="REJECTED",
                reason=f"STATE_ACTION_MISMATCH:{snapshot.state.value}:{decision.decision.value}",
            )
        return ValidationLayerResult(layer=2, status="READY", reason="STATE_ACTION_VALID")


    @staticmethod
    def _layer3(
        snapshot: MarketSnapshot,
        analyst: AnalystOutput,
        reviewer: RiskReviewOutput,
        decision: DecisionOutput,
        *,
        execution_plan: CanonicalExecutionPlan | None = None,
    ) -> ValidationLayerResult:
        if decision.decision in {DecisionType.OPEN, DecisionType.REPLACE_ORDER}:
            if decision.decision == DecisionType.OPEN:
                if not reviewer.approved:
                    return ValidationLayerResult(
                        layer=3, status="REJECTED", reason="RISK_REVIEW_REJECTED"
                    )
                if analyst.best_opportunity is None:
                    return ValidationLayerResult(
                        layer=3, status="REJECTED", reason="ANALYST_PROPOSAL_MISSING"
                    )
                if (
                    reviewer.reviewed_proposal is None
                    or reviewer.reviewed_proposal.model_dump(mode="json")
                    != analyst.best_opportunity.model_dump(mode="json")
                ):
                    return ValidationLayerResult(
                        layer=3,
                        status="REJECTED",
                        reason="ANALYST_REVIEW_MISMATCH",
                    )
            domain = snapshot.feasibility.get(decision.symbol)
            market = next(
                (item for item in snapshot.markets if item.symbol == decision.symbol),
                None,
            )
            if execution_plan is not None:
                if market is None or not isinstance(domain, FeasibilityDomain):
                    return ValidationLayerResult(
                        layer=3, status="REJECTED", reason="FEASIBILITY_UNAVAILABLE"
                    )
                valid, reason = validate_canonical_execution_plan(
                    execution_plan,
                    decision,
                    market,
                    domain,
                    available_usdt=snapshot.account.available_usdt,
                )
                if not valid:
                    return ValidationLayerResult(layer=3, status="REJECTED", reason=reason)
                return ValidationLayerResult(
                    layer=3, status="READY", reason="CANONICAL_EXECUTION_PLAN_VALID"
                )
            if domain == "NOT_IMPLEMENTED" or domain is None or market is None:
                return ValidationLayerResult(
                    layer=3, status="REJECTED", reason="FEASIBILITY_UNAVAILABLE"
                )
            try:
                valid, reason = validate_feasibility_proposal(
                    domain,
                    quantity=decision.quantity,  # type: ignore[arg-type]
                    entry_price=decision.entry_price,  # type: ignore[arg-type]
                    stop_loss=decision.stop_loss,  # type: ignore[arg-type]
                    take_profit=decision.take_profit,  # type: ignore[arg-type]
                    leverage=decision.leverage,  # type: ignore[arg-type]
                    margin_usdt=decision.margin_usdt,  # type: ignore[arg-type]
                    side=decision.side.value,  # type: ignore[union-attr]
                )
            except (TypeError, ValueError, ArithmeticError):
                return ValidationLayerResult(
                    layer=3, status="REJECTED", reason="FEASIBILITY_INPUT_INVALID"
                )
            if not valid:
                return ValidationLayerResult(layer=3, status="REJECTED", reason=reason)
            fee = decision.quantity * decision.entry_price * domain.fee_rate  # type: ignore[operator]
            if decision.margin_usdt + fee > snapshot.account.available_usdt:  # type: ignore[operator]
                return ValidationLayerResult(
                    layer=3, status="REJECTED", reason="MARGIN_EXHAUSTED"
                )
        return ValidationLayerResult(layer=3, status="READY", reason="FEASIBILITY_VALID")


    def _layer4(self, snapshot: MarketSnapshot) -> ValidationLayerResult:
        if self._is_stale(snapshot):
            return ValidationLayerResult(layer=4, status="STALE", reason="STALE_DECISION")
        if self.enforce_snapshot_window:
            reason = validate_analytical_snapshot_window(
                snapshot,
                current_time_ms=self.clock_ms(),
                max_freshness_ms=self.snapshot_max_freshness_ms,
            )
            if reason is not None:
                return ValidationLayerResult(
                    layer=4, status="STALE", reason=reason
                )
        return ValidationLayerResult(layer=4, status="READY", reason="PREFLIGHT_READY")

