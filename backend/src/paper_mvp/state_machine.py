"""Three-state machine and action matrix per spec sections 8, 9, 14.

Enforces:
- FLAT / PENDING_ENTRY / IN_POSITION state transitions
- Allowed action matrix (section 9)
- state_version increment on every state change
- Max 2 new positions per UTC day
- 4-hour cooling after a losing exit
"""

from __future__ import annotations

from dataclasses import dataclass, field

from paper_mvp.models import (
    DecisionType,
    OrderSide,
    OrderType,
    TradingState,
    VirtualOrder,
    VirtualPosition,
)

# ── Allowed actions per state (section 9) ───────────────────────────────

ALLOWED_ACTIONS: dict[TradingState, tuple[DecisionType, ...]] = {
    TradingState.FLAT: (DecisionType.HOLD, DecisionType.OPEN),
    TradingState.PENDING_ENTRY: (
        DecisionType.KEEP_ORDER,
        DecisionType.CANCEL_ORDER,
        DecisionType.REPLACE_ORDER,
    ),
    TradingState.IN_POSITION: (
        DecisionType.HOLD_POSITION,
        DecisionType.CLOSE_EARLY,
    ),
}

# ── Next state after action execution ────────────────────────────────────

_STATE_TRANSITIONS: dict[tuple[TradingState, DecisionType], TradingState] = {
    (TradingState.FLAT, DecisionType.HOLD): TradingState.FLAT,
    (TradingState.FLAT, DecisionType.OPEN): TradingState.PENDING_ENTRY,
    (TradingState.PENDING_ENTRY, DecisionType.KEEP_ORDER): TradingState.PENDING_ENTRY,
    (TradingState.PENDING_ENTRY, DecisionType.CANCEL_ORDER): TradingState.FLAT,
    (TradingState.PENDING_ENTRY, DecisionType.REPLACE_ORDER): TradingState.PENDING_ENTRY,
    (TradingState.IN_POSITION, DecisionType.HOLD_POSITION): TradingState.IN_POSITION,
    (TradingState.IN_POSITION, DecisionType.CLOSE_EARLY): TradingState.FLAT,
}


def allowed_actions(state: TradingState) -> tuple[DecisionType, ...]:
    """Return the tuple of permitted DecisionType values for `state`."""
    return ALLOWED_ACTIONS.get(state, ())


def validate_state_action(state: TradingState, decision: DecisionType) -> bool:
    """Check whether `decision` is permitted in `state`."""
    return decision in allowed_actions(state)


def next_state(state: TradingState, decision: DecisionType) -> TradingState:
    """Return the predicted next state after executing `decision` from `state`.

    Raises ValueError if the state-action combination is illegal.
    """
    key = (state, decision)
    if key not in _STATE_TRANSITIONS:
        raise ValueError(
            f"STATE_ACTION_MISMATCH: state={state.value} decision={decision.value}"
        )
    return _STATE_TRANSITIONS[key]


def resolve_actual_next_state(
    decision: DecisionType,
    order_type: OrderType | None = None,
) -> TradingState:
    """Resolve final state based on decision semantics.

    - OPEN + MARKET → IN_POSITION (instant fill)
    - OPEN + LIMIT → PENDING_ENTRY
    - CANCEL_ORDER → FLAT
    - CLOSE_EARLY → FLAT
    """
    if decision == DecisionType.OPEN:
        if order_type == OrderType.MARKET:
            return TradingState.IN_POSITION
        return TradingState.PENDING_ENTRY
    if decision in (DecisionType.CANCEL_ORDER, DecisionType.CLOSE_EARLY):
        return TradingState.FLAT
    if decision == DecisionType.HOLD:
        return TradingState.FLAT
    if decision == DecisionType.KEEP_ORDER:
        return TradingState.PENDING_ENTRY
    if decision == DecisionType.REPLACE_ORDER:
        return TradingState.PENDING_ENTRY
    if decision == DecisionType.HOLD_POSITION:
        return TradingState.IN_POSITION
    raise ValueError(f"Unknown decision: {decision}")


# ── Runtime constraints ─────────────────────────────────────────────────


@dataclass
class TradingContext:
    """Mutable state used by the state machine for daily-count and cooling."""
    active_order: VirtualOrder | None = None
    active_position: VirtualPosition | None = None
    new_positions_today: int = 0
    today_utc_midnight_ms: int = 0
    last_loss_exit_ms: int = 0
    # Config thresholds
    max_positions_per_day: int = 2
    cooling_ms: int = 4 * 60 * 60 * 1000  # 4 hours


def _utc_midnight(now_ms: int) -> int:
    """Return the UTC midnight timestamp for the given `now_ms`."""
    return now_ms - (now_ms % (24 * 60 * 60 * 1000))


def check_daily_limit(
    ctx: TradingContext,
    now_ms: int,
) -> tuple[bool, str]:
    """Enforce max 2 new open positions per UTC day (section 12)."""
    midnight = _utc_midnight(now_ms)
    if ctx.today_utc_midnight_ms < midnight:
        # New UTC day
        ctx.today_utc_midnight_ms = midnight
        ctx.new_positions_today = 0
    if ctx.new_positions_today >= ctx.max_positions_per_day:
        return False, "DAILY_POSITION_LIMIT_REACHED"
    return True, ""


def check_cooling(
    ctx: TradingContext,
    now_ms: int,
) -> tuple[bool, str]:
    """Enforce 4-hour cooling after a losing exit (section 12)."""
    if ctx.last_loss_exit_ms == 0:
        return True, ""
    elapsed = now_ms - ctx.last_loss_exit_ms
    if elapsed < ctx.cooling_ms:
        remaining_minutes = (ctx.cooling_ms - elapsed) // 60_000
        return False, f"COOLING_PERIOD: {remaining_minutes} min remaining"
    return True, ""


def can_open(
    ctx: TradingContext,
    state: TradingState,
    now_ms: int,
) -> tuple[bool, str]:
    """Check whether a new OPEN is currently allowed (daily limit, cooling, state)."""
    if state is not TradingState.FLAT:
        return False, f"NOT_FLAT: current state is {state.value}"
    ok, reason = check_daily_limit(ctx, now_ms)
    if not ok:
        return False, reason
    ok, reason = check_cooling(ctx, now_ms)
    if not ok:
        return False, reason
    return True, ""
