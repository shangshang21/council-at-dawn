from __future__ import annotations

from decimal import Decimal
from enum import StrEnum
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TradingState(StrEnum):
    FLAT = "FLAT"
    PENDING_ENTRY = "PENDING_ENTRY"
    IN_POSITION = "IN_POSITION"


class RuntimeHealth(StrEnum):
    BOOTING = "BOOTING"
    HEALTHY = "HEALTHY"
    DEGRADED = "DEGRADED"
    SAFE_PAUSED = "SAFE_PAUSED"


class ConnectionState(StrEnum):
    CONNECTED = "CONNECTED"
    DEGRADED = "DEGRADED"
    DISCONNECTED = "DISCONNECTED"
    RECOVERING = "RECOVERING"
    SAFE_PAUSED = "SAFE_PAUSED"


class RunMode(StrEnum):
    LIVE_PAPER = "LIVE_PAPER"
    REPLAY = "REPLAY"
    DEV_INJECT = "DEV_INJECT"
    TEST = "TEST"
    SMOKE = "SMOKE"


class StrictFinancialModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    @field_validator("*", mode="before")
    @classmethod
    def reject_binary_float(cls, value: Any) -> Any:
        if isinstance(value, float):
            raise TypeError("Binary float input is forbidden for financial models")
        return value


class Candle(StrictFinancialModel):
    open_time_ms: int = Field(ge=0)
    close_time_ms: int = Field(ge=0)
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: Decimal

    @field_validator("close_time_ms")
    @classmethod
    def close_after_open(cls, value: int, info: Any) -> int:
        open_time = info.data.get("open_time_ms")
        if open_time is not None and value <= open_time:
            raise ValueError("Candle close_time_ms must be after open_time_ms")
        return value


class SymbolFilters(StrictFinancialModel):
    tick_size: Decimal
    lot_step_size: Decimal
    market_lot_step_size: Decimal
    min_notional: Decimal
    percent_price_multiplier_up: Decimal
    percent_price_multiplier_down: Decimal


class IndicatorSummary(StrictFinancialModel):
    change_4h: Decimal
    change_1d: Decimal


class SymbolMarketData(StrictFinancialModel):
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    exchange_status: str
    tradeable: bool
    untradeable_reasons: tuple[str, ...] = ()
    contract_price: Decimal
    mark_price: Decimal
    best_bid: Decimal
    best_ask: Decimal
    funding_rate: Decimal
    next_funding_time_ms: int = Field(ge=0)
    last_closed_4h: Candle
    last_closed_1d: Candle
    indicators: IndicatorSummary
    filters: SymbolFilters


class MarketBundle(StrictFinancialModel):
    server_time_ms: int = Field(ge=0)
    collected_at_ms: int = Field(ge=0)
    symbols: tuple[SymbolMarketData, SymbolMarketData]
    freshness: dict[str, int]

    @field_validator("symbols")
    @classmethod
    def require_exact_symbols(
        cls, value: tuple[SymbolMarketData, SymbolMarketData]
    ) -> tuple[SymbolMarketData, SymbolMarketData]:
        if {item.symbol for item in value} != {"BTCUSDT", "ETHUSDT"}:
            raise ValueError("A market bundle must contain BTCUSDT and ETHUSDT")
        close_times = {item.last_closed_4h.close_time_ms for item in value}
        if len(close_times) != 1:
            raise ValueError("BTC and ETH must share one confirmed 4h close boundary")
        return tuple(sorted(value, key=lambda item: item.symbol))  # type: ignore[return-value]


class RealtimeMarketEvent(StrictFinancialModel):
    event_id: Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]
    event_type: Literal["TRADE", "BOOK_TICKER", "MARK_PRICE"]
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    event_time_ms: int = Field(ge=0)
    received_at_ms: int = Field(ge=0)
    update_id: int = Field(ge=0)
    contract_price: Decimal | None = None
    best_bid: Decimal | None = None
    best_ask: Decimal | None = None
    mark_price: Decimal | None = None
    funding_rate: Decimal | None = None
    next_funding_time_ms: int | None = Field(default=None, ge=0)


class AccountSnapshot(StrictFinancialModel):
    balance_usdt: Decimal
    equity_usdt: Decimal
    available_usdt: Decimal
    margin_used_usdt: Decimal
    realized_pnl_usdt: Decimal
    unrealized_pnl_usdt: Decimal
    fees_usdt: Decimal
    funding_usdt: Decimal = Decimal("0")


class ClosestAction(StrictFinancialModel):
    decision: Literal["OPEN"]
    status: Literal["NOT_EVALUATED"]
    non_executable: Literal[True]


class HoldDecision(StrictFinancialModel):
    decision_id: str
    decision: Literal["HOLD"]
    hold_reason: str
    missing_conditions: tuple[str, ...]
    closest_action: ClosestAction
    snapshot_id: str
    state_version: int = Field(ge=0)
    source: Literal["FIXED_HOLD"]
    created_at_ms: int = Field(ge=0)


class FeasibilityDomain(StrictFinancialModel):
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    tradeable: bool
    untradeable_reasons: tuple[str, ...] = ()
    min_quantity: Decimal
    max_quantity: Decimal
    min_notional: Decimal
    max_notional: Decimal
    leverage_max: Decimal
    margin_max_usdt: Decimal
    max_loss_usdt: Decimal
    min_risk_reward: Decimal
    fee_rate: Decimal
    slippage_bps: Decimal


class MarketSnapshot(StrictFinancialModel):
    snapshot_id: str
    generated_at_ms: int = Field(ge=0)
    # Public exchange time is kept separate from the local collection time.
    # Older persisted snapshots may not contain it; the formal OFFICIAL path
    # treats a missing value as unsafe rather than silently inferring it.
    exchange_server_time_ms: int | None = Field(default=None, ge=0)
    run_mode: RunMode
    experiment_id: str
    test_run_id: None = None
    source: Literal["PUBLIC_BINANCE"]
    state: TradingState
    state_version: int = Field(ge=0)
    account: AccountSnapshot
    allowed_actions: tuple[str, ...]
    feasibility: dict[str, FeasibilityDomain | Literal["NOT_IMPLEMENTED"]]
    markets: tuple[SymbolMarketData, ...]
    freshness: dict[str, int]
    snapshot_hash: Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


class AnalyticalSnapshot(MarketSnapshot):
    """Immutable market/account input shared by one A/B/C meeting.

    ``MarketSnapshot`` remains the compatibility DTO used by replay and older
    callers.  Formal live meetings now materialize this explicit subtype so
    the analysis input cannot be mistaken for the later execution quote.
    """

    snapshot_kind: Literal["ANALYTICAL"] = "ANALYTICAL"

    @property
    def analytical_snapshot_id(self) -> str:
        return self.snapshot_id


class ExecutionSnapshot(StrictFinancialModel):
    """Fresh market/account state captured immediately before paper execution."""

    execution_snapshot_id: str
    analytical_snapshot_id: str
    generated_at_ms: int = Field(ge=0)
    exchange_server_time_ms: int = Field(ge=0)
    current_4h_bucket_ms: int = Field(ge=0)
    state: TradingState
    state_version: int = Field(ge=0)
    account: AccountSnapshot
    markets: tuple[SymbolMarketData, ...]
    source_type: str
    snapshot_hash: Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]

    @field_validator("markets")
    @classmethod
    def require_unique_symbols(
        cls, value: tuple[SymbolMarketData, ...]
    ) -> tuple[SymbolMarketData, ...]:
        symbols = [item.symbol for item in value]
        if not symbols or len(symbols) != len(set(symbols)):
            raise ValueError("An execution snapshot must contain unique market symbols")
        return tuple(sorted(value, key=lambda item: item.symbol))


class DecisionType(StrEnum):
    HOLD = "HOLD"
    OPEN = "OPEN"
    KEEP_ORDER = "KEEP_ORDER"
    CANCEL_ORDER = "CANCEL_ORDER"
    REPLACE_ORDER = "REPLACE_ORDER"
    HOLD_POSITION = "HOLD_POSITION"
    CLOSE_EARLY = "CLOSE_EARLY"


class OrderSide(StrEnum):
    LONG = "LONG"
    SHORT = "SHORT"


class OrderType(StrEnum):
    MARKET = "MARKET"
    LIMIT = "LIMIT"


class OrderStatus(StrEnum):
    NEW = "NEW"
    ACCEPTED = "ACCEPTED"
    ACTIVE = "ACTIVE"
    PARTIALLY_FILLED = "PARTIALLY_FILLED"
    FILLED = "FILLED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"
    REPLACED = "REPLACED"
    REJECTED = "REJECTED"


class PositionStatus(StrEnum):
    OPEN = "OPEN"
    CLOSED = "CLOSED"


class VirtualOrder(StrictFinancialModel):
    order_id: str
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    side: OrderSide
    order_type: OrderType
    quantity: Decimal
    limit_price: Decimal | None = None
    leverage: Decimal
    margin_usdt: Decimal
    stop_loss: Decimal
    take_profit: Decimal
    created_at_ms: int = Field(ge=0)
    expires_at_ms: int | None = Field(default=None, ge=0)
    status: OrderStatus
    filled_at_ms: int | None = None
    filled_price: Decimal | None = None
    cancelled_at_ms: int | None = None
    replaces_order_id: str | None = None
    replaced_by_order_id: str | None = None
    snapshot_id: str
    state_version: int = Field(ge=0)
    source: str
    filled_quantity: Decimal = Decimal("0")
    entry_price: Decimal | None = None
    idempotency_key: str | None = None
    rejection_reason: str | None = None


class VirtualPosition(StrictFinancialModel):
    position_id: str
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    side: OrderSide
    quantity: Decimal
    entry_price: Decimal
    entry_time_ms: int = Field(ge=0)
    stop_loss: Decimal
    take_profit: Decimal
    leverage: Decimal
    margin_usdt: Decimal
    status: PositionStatus
    closed_at_ms: int | None = None
    closed_price: Decimal | None = None
    closed_reason: str | None = None
    realized_pnl_usdt: Decimal
    fees_usdt: Decimal
    snapshot_id: str
    order_id: str


class AIDecision(StrictFinancialModel):
    decision_id: str
    decision: DecisionType
    snapshot_id: str
    state_version: int = Field(ge=0)
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    side: OrderSide | None = None
    order_type: OrderType | None = None
    entry_price: Decimal | None = None
    stop_loss: Decimal | None = None
    take_profit: Decimal | None = None
    leverage: Decimal | None = None
    margin_usdt: Decimal | None = None
    quantity: Decimal | None = None
    valid_hours: int | None = None
    confidence: Decimal | None = None
    reason: str
    hold_reason: str | None = None
    missing_conditions: tuple[str, ...] = ()
    closest_action: str | None = None
    non_executable: bool = False
    source: str
    created_at_ms: int = Field(ge=0)
    analyst_a_view: str | None = None
    reviewer_b_view: str | None = None
    format_correction_used: bool = False


class RuntimeStatus(BaseModel):
    model_config = ConfigDict(extra="forbid")

    health: RuntimeHealth
    state: TradingState
    state_version: int
    run_mode: RunMode
    experiment_id: str
    balance_usdt: str
    last_snapshot_id: str | None
    last_snapshot_hash: str | None
    last_decision: Literal["HOLD"] | None
    last_success_at_ms: int | None
    last_error_at_ms: int | None = None
    last_error_code: str | None = None
    last_error_message: str | None = None
    freshness: dict[str, int] = {}
    degraded_reasons: list[str] = []
    features: dict[str, str] = {}
    available_usdt: str = "200"
    frozen_usdt: str = "0"
    realized_pnl_usdt: str = "0"
    unrealized_pnl_usdt: str = "0"
    fees_usdt: str = "0"
    recovery_status: str = "NOT_RUN"
    recovery_message: str | None = None
    safe_pause_latched: bool = False
    safe_pause_reason: str | None = None
    safe_pause_causes: list[str] = []
    safe_pause_first_at_ms: int | None = None
    lifecycle_status: str = "RUNNING"
    lifecycle_reason: str | None = None
    reconciliation: dict[str, Any] = {}
    health_checks: dict[str, Any] = {}
    idempotency_conflicts: int = 0
    active_order: dict[str, Any] | None = None
    active_position: dict[str, Any] | None = None
    recent_fills: list[dict[str, Any]] = []
    funding_usdt: str = "0"
    last_execution: dict[str, Any] | None = None
    ai_provider_status: str = "NOT_CONFIGURED"
    last_ai_meeting: dict[str, Any] | None = None
    injector_status: str = "DISABLED"
    last_fault_injection: dict[str, Any] | None = None
    connection_state: ConnectionState = ConnectionState.CONNECTED
    last_event_id: str | None = None
    last_event_time_ms: int | None = None
    queue_pending: int = 0
    queue_retry_pending: int = 0
    queue_dead_letter: int = 0
    last_event_checkpoint: dict[str, Any] | None = None
    backfill_in_progress: bool = False
    backfill_from_ms: int | None = None
    backfill_to_ms: int | None = None
