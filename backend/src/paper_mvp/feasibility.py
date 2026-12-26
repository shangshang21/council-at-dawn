"""Dynamic feasibility domain per spec sections 11, 28.3, and 28.4.

Computes tradeable quantity / notional / leverage / margin boundaries
for a single symbol given current filters, price, and account equity.
All amounts use Decimal; binary float is forbidden in financial paths.
"""

from __future__ import annotations

from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal

from paper_mvp.models import FeasibilityDomain, SymbolMarketData


def _round_down(value: Decimal, step: Decimal) -> Decimal:
    """Round value down to the nearest multiple of step."""
    if step <= 0:
        return value
    return (value / step).to_integral_value(ROUND_FLOOR) * step


def _round_up(value: Decimal, step: Decimal) -> Decimal:
    """Round value up to the nearest multiple of step."""
    if step <= 0:
        return value
    return (value / step).to_integral_value(ROUND_CEILING) * step


_DEFAULT_FEE_RATE = Decimal("0.0004")       # 0.04 % taker
_DEFAULT_SLIPPAGE_BPS = Decimal("5")        # 0.05 %
_MAX_LEVERAGE = 5
_MAX_MARGIN_RATIO = Decimal("0.5")          # 50 % of equity
_MAX_LOSS_RATIO = Decimal("0.02")           # 2 % of equity
_MIN_RISK_REWARD = Decimal("1.5")


def compute_feasibility(
    symbol_data: SymbolMarketData,
    equity_usdt: Decimal,
    *,
    max_leverage: int = _MAX_LEVERAGE,
    max_margin_ratio: Decimal = _MAX_MARGIN_RATIO,
    max_loss_ratio: Decimal = _MAX_LOSS_RATIO,
    max_loss_absolute_cap_usdt: Decimal | None = None,
    min_rr: Decimal = _MIN_RISK_REWARD,
    fee_rate: Decimal = _DEFAULT_FEE_RATE,
    slippage_bps: Decimal = _DEFAULT_SLIPPAGE_BPS,
) -> FeasibilityDomain:
    """Compute the feasible trading domain for one symbol.

    Returns UNTRADEABLE when no valid quantity × price × leverage
    combination satisfies the mandatory constraints (sections 11, 12, 28.3).
    """

    reasons: list[str] = list(symbol_data.untradeable_reasons)

    # ── guard: symbol must be TRADING ──────────────────────────────────
    if symbol_data.exchange_status != "TRADING":
        reasons.append(f"SYMBOL_STATUS_{symbol_data.exchange_status}")

    # ── guard: prices must be positive ─────────────────────────────────
    price = symbol_data.contract_price
    if price <= 0:
        reasons.append("PRICE_NOT_POSITIVE")

    # ── guard: equity must be positive ─────────────────────────────────
    if equity_usdt <= 0:
        reasons.append("EQUITY_NOT_POSITIVE")

    if reasons:
        return FeasibilityDomain(
            symbol=symbol_data.symbol,
            tradeable=False,
            untradeable_reasons=tuple(reasons),
            min_quantity=Decimal("0"),
            max_quantity=Decimal("0"),
            min_notional=Decimal("0"),
            max_notional=Decimal("0"),
            leverage_max=Decimal("0"),
            margin_max_usdt=Decimal("0"),
            max_loss_usdt=Decimal("0"),
            min_risk_reward=min_rr,
            fee_rate=fee_rate,
            slippage_bps=slippage_bps,
        )

    filters = symbol_data.filters
    step_size = max(filters.lot_step_size, Decimal("0"))
    min_notional_filter = max(filters.min_notional, Decimal("0"))

    # ── position sizing bounds ─────────────────────────────────────────
    margin_max = (equity_usdt * max_margin_ratio).quantize(
        Decimal("0.01"), ROUND_FLOOR
    )
    max_notional_raw = margin_max * Decimal(max_leverage)
    max_qty_raw = max_notional_raw / price

    max_quantity = _round_down(max_qty_raw, step_size) if step_size > 0 else max_qty_raw
    max_notional = max_quantity * price

    if max_quantity <= 0 or max_notional < min_notional_filter:
        reasons.append("POSITION_TOO_SMALL")

    # ── minimum quantity from MIN_NOTIONAL ─────────────────────────────
    if min_notional_filter > 0:
        min_qty_raw = min_notional_filter / price
        min_quantity = (
            _round_up(min_qty_raw, step_size) if step_size > 0 else min_qty_raw
        )
    else:
        min_quantity = step_size if step_size > 0 else Decimal("0")

    if min_quantity > max_quantity or min_quantity * price < min_notional_filter:
        reasons.append("MIN_NOTIONAL_EXCEEDS_MAX")

    # ── loss budget check (section 28.4 + S3 单笔亏损口径) ─────────────
    # S3：effective = min(equity × ratio, absolute_cap)；与 execution plan
    # 共用同一权威实现（risk_math.compute_effective_max_loss_usdt）。
    # 权益不可信 → 拒绝开仓（fail closed，禁止回落默认值）。
    from paper_mvp.risk_math import (
        EquityNotTrustedError,
        compute_effective_max_loss_usdt,
    )

    if max_loss_absolute_cap_usdt is not None:
        try:
            max_loss_usdt = compute_effective_max_loss_usdt(
                equity_usdt=equity_usdt,
                max_loss_ratio=max_loss_ratio,
                max_loss_absolute_cap_usdt=max_loss_absolute_cap_usdt,
            )
        except EquityNotTrustedError as exc:
            reasons.append(f"EQUITY_NOT_TRUSTED:{exc}")
            max_loss_usdt = Decimal("0")
    else:
        # 未显式提供绝对上限 → 纯 ratio 历史行为（调用方未启用 S3 口径）
        max_loss_usdt = (equity_usdt * max_loss_ratio).quantize(
            Decimal("0.01"), ROUND_FLOOR
        )
    slip_dec = slippage_bps / Decimal("10000")
    # total fixed cost = open fee + close fee + entry slippage + exit slippage
    fixed_cost_ratio = Decimal("2") * (fee_rate + slip_dec)
    fixed_costs = max_notional * fixed_cost_ratio

    if fixed_costs > max_loss_usdt:
        reasons.append("FEES_EXCEED_MAX_LOSS")

    if reasons and not symbol_data.tradeable:
        # Already had untradeable reasons from market data; append ours
        pass
    elif reasons:
        pass  # New reasons → UNTRADEABLE

    tradeable = len(reasons) == 0

    return FeasibilityDomain(
        symbol=symbol_data.symbol,
        tradeable=tradeable,
        untradeable_reasons=tuple(reasons),
        min_quantity=min_quantity if not reasons else Decimal("0"),
        max_quantity=max_quantity if max_quantity > 0 else Decimal("0"),
        min_notional=(
            min_quantity * price if not reasons and min_quantity > 0 else Decimal("0")
        ),
        max_notional=max_notional.quantize(Decimal("0.01")),
        leverage_max=Decimal(max_leverage),
        margin_max_usdt=margin_max,
        max_loss_usdt=max_loss_usdt,
        min_risk_reward=min_rr,
        fee_rate=fee_rate,
        slippage_bps=slippage_bps,
    )


def validate_feasibility_proposal(
    feasibility: FeasibilityDomain,
    *,
    quantity: Decimal,
    entry_price: Decimal,
    stop_loss: Decimal,
    take_profit: Decimal,
    leverage: Decimal,
    margin_usdt: Decimal,
    side: str,  # "LONG" | "SHORT"
) -> tuple[bool, str]:
    """Validate a specific trading proposal against the feasibility domain.

    Returns (is_valid, rejection_reason).
    Checks: quantity bounds, notional bounds, leverage, margin,
    price direction, max loss, and risk/reward ratio (sections 11, 12, 28.3).
    """
    if not feasibility.tradeable:
        return False, "FEASIBILITY_UNTRADEABLE"

    # quantity bounds
    if quantity < feasibility.min_quantity:
        return False, "QUANTITY_BELOW_MIN"
    if quantity > feasibility.max_quantity:
        return False, "QUANTITY_ABOVE_MAX"

    # notional bounds
    notional = quantity * entry_price
    if notional < feasibility.min_notional:
        return False, "NOTIONAL_BELOW_MIN"
    if notional > feasibility.max_notional:
        return False, "NOTIONAL_ABOVE_MAX"

    # leverage
    if leverage < 1:
        return False, "LEVERAGE_BELOW_MIN"
    if leverage > feasibility.leverage_max:
        return False, "LEVERAGE_ABOVE_MAX"

    # margin
    if margin_usdt < 0:
        return False, "MARGIN_NEGATIVE"
    margin_implied = notional / leverage
    # One-sided consistency: over-margin is always legal (bounded by
    # MARGIN_ABOVE_MAX below).  Reject only under-margin beyond tolerance.
    # The tolerance absorbs the MARKET entry_price vs expected-fill
    # (slippage-inclusive) price basis used by the canonical plan.
    if margin_usdt + Decimal("0.01") < margin_implied:
        return False, "MARGIN_LEVERAGE_MISMATCH"
    if margin_usdt > feasibility.margin_max_usdt:
        return False, "MARGIN_ABOVE_MAX"

    # price direction (section 28.3)
    if side == "LONG":
        if not (stop_loss < entry_price < take_profit):
            return False, "PRICE_DIRECTION_INVALID_LONG"
    elif side == "SHORT":
        if not (take_profit < entry_price < stop_loss):
            return False, "PRICE_DIRECTION_INVALID_SHORT"
    else:
        return False, "INVALID_SIDE"

    # max loss (section 28.4)
    slip_dec = feasibility.slippage_bps / Decimal("10000")
    fixed_cost = notional * Decimal("2") * (feasibility.fee_rate + slip_dec)
    if side == "LONG":
        price_loss = (entry_price - stop_loss) * quantity
    else:
        price_loss = (stop_loss - entry_price) * quantity
    total_loss = price_loss + fixed_cost
    if total_loss > feasibility.max_loss_usdt:
        return False, "MAX_LOSS_EXCEEDED"

    # risk/reward (section 12) — R01：唯一权威净 RR（毛 RR 不得开门）
    if price_loss <= 0:
        return False, "STOP_LOSS_TOO_CLOSE"
    from paper_mvp.risk_math import (  # noqa: PLC0415
        compute_net_risk_reward,
        net_rr_passes,
    )

    rr_obj = compute_net_risk_reward(
        side=side,
        entry_price=entry_price,
        take_profit=take_profit,
        stop_loss=stop_loss,
        quantity=quantity,
        fee_rate_open=feasibility.fee_rate,
        fee_rate_reward_exit=feasibility.fee_rate,
        fee_rate_loss_exit=feasibility.fee_rate,
        slippage_bps_open=feasibility.slippage_bps,
        slippage_bps_reward_exit=feasibility.slippage_bps,
        slippage_bps_loss_exit=feasibility.slippage_bps,
    )
    if not net_rr_passes(rr_obj, min_risk_reward=feasibility.min_risk_reward):
        return False, "RISK_REWARD_BELOW_MIN"

    return True, ""
