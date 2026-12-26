from __future__ import annotations

from decimal import Decimal
from typing import Literal

from paper_mvp.canonical import canonical_sha256
from paper_mvp.feasibility import compute_feasibility
from paper_mvp.state_machine import allowed_actions
from paper_mvp.models import (
    AccountSnapshot,
    AnalyticalSnapshot,
    ExecutionSnapshot,
    FeasibilityDomain,
    MarketBundle,
    MarketSnapshot,
    SymbolMarketData,
    RunMode,
    TradingState,
)


FOUR_HOURS_MS = 4 * 60 * 60 * 1000


def four_hour_bucket_ms(value_ms: int) -> int:
    """Return the UTC 4-hour bucket for a millisecond timestamp."""

    return value_ms - (value_ms % FOUR_HOURS_MS)


def validate_snapshot_window(
    snapshot: MarketSnapshot,
    *,
    current_time_ms: int,
    max_freshness_ms: int,
    exchange_server_time_ms: int | None = None,
    enforce_age: bool = True,
) -> str | None:
    """Fail closed on formal-run snapshot age and candle-boundary violations.

    This check is deliberately opt-in for compatibility with historical
    replay fixtures.  The OFFICIAL pipeline and its execution preflight call
    it both before A and immediately before the broker boundary.
    """

    generated = snapshot.generated_at_ms
    exchange_time = (
        snapshot.exchange_server_time_ms
        if exchange_server_time_ms is None
        else exchange_server_time_ms
    )
    if generated <= 0:
        return "SNAPSHOT_GENERATED_AT_MISSING"
    if exchange_time is None or exchange_time <= 0:
        return "SNAPSHOT_EXCHANGE_TIME_MISSING"
    if current_time_ms < generated:
        return "SNAPSHOT_CLOCK_REGRESSION"
    if abs(exchange_time - generated) > max_freshness_ms:
        return "SNAPSHOT_EXCHANGE_TIME_SKEW"
    if enforce_age and current_time_ms - generated > max_freshness_ms:
        return "SNAPSHOT_STALE"
    if four_hour_bucket_ms(current_time_ms) != four_hour_bucket_ms(generated):
        return "SNAPSHOT_CROSSED_4H_BOUNDARY"

    close_times = {
        market.last_closed_4h.close_time_ms for market in snapshot.markets
    }
    if len(close_times) != 1:
        return "SNAPSHOT_4H_CLOSE_MISMATCH"
    close_time = next(iter(close_times))
    if close_time >= exchange_time:
        return "SNAPSHOT_4H_CANDLE_NOT_CLOSED"
    if close_time > generated:
        return "SNAPSHOT_4H_CLOSE_AFTER_GENERATION"

    for market in snapshot.markets:
        if market.last_closed_1d.close_time_ms >= exchange_time:
            return "SNAPSHOT_DAILY_CANDLE_NOT_CLOSED"
    for key, observed_at in snapshot.freshness.items():
        if not isinstance(observed_at, int) or observed_at <= 0:
            return f"SNAPSHOT_FRESHNESS_MISSING:{key}"
        if observed_at > generated:
            return f"SNAPSHOT_FRESHNESS_AFTER_GENERATION:{key}"
        if generated - observed_at > max_freshness_ms:
            return f"SNAPSHOT_DATA_STALE:{key}"
    return None


def validate_analytical_snapshot_window(
    snapshot: MarketSnapshot,
    *,
    current_time_ms: int,
    max_freshness_ms: int,
) -> str | None:
    """Validate the immutable A/B/C input without applying execution age.

    The collection-time freshness checks still apply, as do clock and closed
    candle checks.  A meeting may take longer than the execution quote window
    while remaining valid, provided its 180-second deadline and 4h boundary
    rules hold.
    """

    return validate_snapshot_window(
        snapshot,
        current_time_ms=current_time_ms,
        max_freshness_ms=max_freshness_ms,
        exchange_server_time_ms=snapshot.exchange_server_time_ms,
        enforce_age=False,
    )


def build_execution_snapshot(
    analytical_snapshot: MarketSnapshot,
    *,
    markets: tuple[SymbolMarketData, ...],
    generated_at_ms: int,
    exchange_server_time_ms: int,
    account: AccountSnapshot,
    state: TradingState,
    state_version: int,
    source_type: str,
) -> ExecutionSnapshot:
    """Create a new quote snapshot; never reuse analytical bid/ask/mark data."""

    bucket = four_hour_bucket_ms(exchange_server_time_ms)
    execution_snapshot_id = (
        f"{analytical_snapshot.experiment_id}:execution:{bucket}:{generated_at_ms}"
    )
    content = {
        "execution_snapshot_id": execution_snapshot_id,
        "analytical_snapshot_id": analytical_snapshot.snapshot_id,
        "generated_at_ms": generated_at_ms,
        "exchange_server_time_ms": exchange_server_time_ms,
        "current_4h_bucket_ms": bucket,
        "state": state,
        "state_version": state_version,
        "account": account,
        "markets": markets,
        "source_type": source_type,
    }
    return ExecutionSnapshot(
        **content,
        snapshot_hash=canonical_sha256(content),
    )


def validate_execution_snapshot(
    snapshot: ExecutionSnapshot,
    analytical_snapshot: MarketSnapshot,
    *,
    current_exchange_time_ms: int,
    max_freshness_ms: int,
) -> str | None:
    """Fail closed on the fresh quote used by the broker boundary."""

    if snapshot.analytical_snapshot_id != analytical_snapshot.snapshot_id:
        return "EXECUTION_ANALYTICAL_SNAPSHOT_MISMATCH"
    if snapshot.generated_at_ms <= 0 or snapshot.exchange_server_time_ms <= 0:
        return "EXECUTION_SNAPSHOT_GENERATED_AT_MISSING"
    if current_exchange_time_ms < snapshot.generated_at_ms:
        return "EXECUTION_SNAPSHOT_CLOCK_REGRESSION"
    if current_exchange_time_ms - snapshot.generated_at_ms > max_freshness_ms:
        return "EXECUTION_SNAPSHOT_STALE"
    if snapshot.current_4h_bucket_ms != four_hour_bucket_ms(current_exchange_time_ms):
        return "EXECUTION_SNAPSHOT_CROSSED_4H_BOUNDARY"
    analysis_time = analytical_snapshot.exchange_server_time_ms
    if analysis_time is None or analysis_time <= 0:
        return "ANALYTICAL_SNAPSHOT_EXCHANGE_TIME_MISSING"
    if four_hour_bucket_ms(analysis_time) != snapshot.current_4h_bucket_ms:
        return "EXECUTION_ANALYTICAL_SNAPSHOT_CROSSED_4H_BOUNDARY"
    close_times = {market.last_closed_4h.close_time_ms for market in snapshot.markets}
    if len(close_times) != 1:
        return "EXECUTION_4H_CLOSE_MISMATCH"
    if next(iter(close_times)) >= snapshot.exchange_server_time_ms:
        return "EXECUTION_4H_CANDLE_NOT_CLOSED"
    return None


def build_snapshot(
    bundle: MarketBundle,
    *,
    experiment_id: str,
    state: TradingState,
    state_version: int,
    account: AccountSnapshot | None = None,
    run_mode: RunMode = RunMode.LIVE_PAPER,
) -> AnalyticalSnapshot:
    close_time_ms = bundle.symbols[0].last_closed_4h.close_time_ms
    snapshot_id = f"{experiment_id}:4h:{close_time_ms}"

    if account is None:
        account = AccountSnapshot(
            balance_usdt=Decimal("200"),
            equity_usdt=Decimal("200"),
            available_usdt=Decimal("200"),
            margin_used_usdt=Decimal("0"),
            realized_pnl_usdt=Decimal("0"),
            unrealized_pnl_usdt=Decimal("0"),
            fees_usdt=Decimal("0"),
        )

    # Compute feasibility for both symbols
    feasibility_map: dict[str, FeasibilityDomain | Literal["NOT_IMPLEMENTED"]] = {}
    for symbol_data in bundle.symbols:
        try:
            domain = compute_feasibility(symbol_data, account.equity_usdt)
            feasibility_map[symbol_data.symbol] = domain
        except Exception:
            feasibility_map[symbol_data.symbol] = "NOT_IMPLEMENTED"

    actions = tuple(a.value for a in allowed_actions(state))

    content = {
        "snapshot_id": snapshot_id,
        "generated_at_ms": bundle.collected_at_ms,
        "exchange_server_time_ms": bundle.server_time_ms,
        "run_mode": run_mode,
        "experiment_id": experiment_id,
        "test_run_id": None,
        "source": "PUBLIC_BINANCE",
        "state": state,
        "state_version": state_version,
        "account": account,
        "allowed_actions": actions,
        "feasibility": feasibility_map,
        "markets": bundle.symbols,
        "freshness": bundle.freshness,
        "snapshot_kind": "ANALYTICAL",
    }
    return AnalyticalSnapshot(**content, snapshot_hash=canonical_sha256(content))
