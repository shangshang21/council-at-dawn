"""Deterministic execution-plan normalization and risk accounting.

The provider-neutral meeting produces a proposal.  This module is the single
financial boundary between that proposal and the paper broker.  It applies
exchange filters first, then conservative fills, costs, and risk checks.  The
result is immutable and hashable so validation and execution can prove that
they used the same numbers.
"""

from __future__ import annotations

from decimal import ROUND_CEILING, ROUND_FLOOR, ROUND_HALF_UP, Decimal, localcontext
from typing import Any, Literal

from pydantic import Field

from paper_mvp.canonical import canonical_sha256
from paper_mvp.models import (
    FeasibilityDomain,
    OrderSide,
    OrderType,
    StrictFinancialModel,
    SymbolMarketData,
)


CALCULATION_VERSION = "stage7.3-b2-risk-recalc-v1"
QUANTIZATION_VERSION = "decimal-50-price-protective-floor-qty-floor-money-ceil-v1"
PRICE_QUANTUM = Decimal("0.00000001")
MONEY_QUANTUM = Decimal("0.0001")
RATIO_QUANTUM = Decimal("0.000001")


class ExecutionPlanError(ValueError):
    """A proposal cannot be represented as a safe canonical execution plan."""

    def __init__(self, code: str, detail: str = "") -> None:
        self.code = code
        self.detail = detail
        super().__init__(f"{code}{':' + detail if detail else ''}")


class CanonicalExecutionPlan(StrictFinancialModel):
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    direction: OrderSide
    entry_type: OrderType
    requested_entry_price: Decimal
    normalized_entry_price: Decimal
    expected_fill_price: Decimal
    stop_loss_requested: Decimal
    stop_loss_normalized: Decimal
    take_profit_requested: Decimal
    take_profit_normalized: Decimal
    quantity_requested: Decimal
    quantity_normalized: Decimal
    leverage: Decimal
    margin_usdt: Decimal
    required_margin_usdt: Decimal
    notional: Decimal
    fee_estimate_open: Decimal
    fee_estimate_close: Decimal
    slippage_estimate_open: Decimal
    slippage_estimate_close: Decimal
    funding_estimate: Decimal
    gross_profit_at_tp: Decimal
    price_loss_at_sl: Decimal
    total_cost_if_profit: Decimal
    total_cost_if_loss: Decimal
    net_profit_at_tp: Decimal
    net_loss_at_sl: Decimal
    gross_reward_risk_ratio: Decimal
    net_reward_risk_ratio: Decimal
    max_loss_limit_usdt: Decimal
    leverage_limit: Decimal
    margin_limit_usdt: Decimal
    min_net_reward_risk: Decimal
    max_loss_utilization: Decimal
    max_loss_passed: bool
    net_reward_risk_passed: bool
    snapshot_id: str = Field(min_length=1)
    state_version: int = Field(ge=0)
    calculation_version: Literal[CALCULATION_VERSION]
    quantization_version: Literal[QUANTIZATION_VERSION]
    plan_hash: str = Field(pattern=r"^[a-f0-9]{64}$")


def _finite(value: Any, name: str) -> Decimal:
    if isinstance(value, bool):
        raise ExecutionPlanError("INVALID_DECIMAL", name)
    try:
        result = value if isinstance(value, Decimal) else Decimal(str(value))
    except (TypeError, ValueError, ArithmeticError) as exc:
        raise ExecutionPlanError("INVALID_DECIMAL", name) from exc
    if not result.is_finite():
        raise ExecutionPlanError("NON_FINITE_DECIMAL", name)
    return result


def _positive(value: Any, name: str) -> Decimal:
    result = _finite(value, name)
    if result <= 0:
        raise ExecutionPlanError("NON_POSITIVE_VALUE", name)
    return result


def _floor_step(value: Decimal, step: Decimal) -> Decimal:
    if step <= 0:
        raise ExecutionPlanError("INVALID_FILTER", "step_size")
    return (value / step).to_integral_value(rounding=ROUND_FLOOR) * step


def _ceil_step(value: Decimal, step: Decimal) -> Decimal:
    if step <= 0:
        raise ExecutionPlanError("INVALID_FILTER", "tick_size")
    return (value / step).to_integral_value(rounding=ROUND_CEILING) * step


def _protective_price(value: Decimal, tick: Decimal, side: OrderSide) -> Decimal:
    # LONG stop/TP both floor; SHORT stop/TP both ceiling.  This is the
    # frozen V1.5 conservative rule: neither protection price is improved by
    # rounding.
    return _floor_step(value, tick) if side is OrderSide.LONG else _ceil_step(value, tick)


def _entry_price(value: Decimal, tick: Decimal, side: OrderSide, order_type: OrderType) -> Decimal:
    if order_type is OrderType.LIMIT:
        # Passive limit rounding: LONG down, SHORT up.
        return _floor_step(value, tick) if side is OrderSide.LONG else _ceil_step(value, tick)
    # A requested MARKET entry is only a reference.  The actual reference is
    # best bid/ask and is normalized separately below.
    return _ceil_step(value, tick) if side is OrderSide.LONG else _floor_step(value, tick)


def _adverse_fill(reference: Decimal, side: OrderSide, tick: Decimal, slippage_bps: Decimal) -> Decimal:
    ratio = slippage_bps / Decimal("10000")
    raw = reference * (Decimal("1") + ratio if side is OrderSide.LONG else Decimal("1") - ratio)
    return _ceil_step(raw, tick) if side is OrderSide.LONG else _floor_step(raw, tick)


def _exit_fill(protection: Decimal, position_side: OrderSide, tick: Decimal, slippage_bps: Decimal) -> Decimal:
    exit_side = OrderSide.SHORT if position_side is OrderSide.LONG else OrderSide.LONG
    return _adverse_fill(protection, exit_side, tick, slippage_bps)


def _fee(notional: Decimal, rate: Decimal) -> Decimal:
    return (notional * rate).quantize(MONEY_QUANTUM, rounding=ROUND_HALF_UP)


def _money(value: Decimal, *, conservative_loss: bool = False) -> Decimal:
    return value.quantize(
        MONEY_QUANTUM,
        rounding=ROUND_CEILING if conservative_loss else ROUND_FLOOR,
    )


def _ratio(value: Decimal) -> Decimal:
    return value.quantize(RATIO_QUANTUM, rounding=ROUND_FLOOR)


def _plan_hash(plan: CanonicalExecutionPlan) -> str:
    return canonical_sha256(
        {key: value for key, value in plan.model_dump(mode="json").items() if key != "plan_hash"}
    )


def calculate_canonical_execution_plan(
    decision: Any,
    market: SymbolMarketData,
    feasibility: FeasibilityDomain,
    *,
    fee_rate_open: Decimal = Decimal("0.0004"),
    fee_rate_close: Decimal = Decimal("0.0004"),
    fee_rate_reward_exit: Decimal | None = None,
    fee_rate_loss_exit: Decimal | None = None,
    slippage_bps_open: Decimal | None = None,
    slippage_bps_close: Decimal | None = None,
    slippage_bps_reward_exit: Decimal | None = None,
    slippage_bps_loss_exit: Decimal | None = None,
    funding_estimate: Decimal = Decimal("0"),
) -> CanonicalExecutionPlan:
    """Calculate a plan, including failed risk flags, without executing it.

    R01（PRE_RETRY_48H 真实语义）：净风险收益计算委托**共享权威函数**
    compute_net_risk_reward（与 feasibility 同一实现，禁止复制公式）。
    盈利/亏损路径退出费率与滑点可不同（fee_rate_reward_exit 等，缺省=fee_rate_close/
    slippage_bps_close）。
    """

    with localcontext() as context:
        context.prec = 50
        try:
            side = OrderSide(decision.side)
            entry_type = OrderType(decision.order_type)
        except (TypeError, ValueError) as exc:
            raise ExecutionPlanError("ORDER_FIELDS_MISSING") from exc
        if decision.symbol != market.symbol:
            raise ExecutionPlanError("SYMBOL_MISMATCH")
        required_names = (
            "entry_price",
            "stop_loss",
            "take_profit",
            "quantity",
            "leverage",
            "margin_usdt",
        )
        if any(getattr(decision, name, None) is None for name in required_names):
            raise ExecutionPlanError("ORDER_FIELDS_MISSING")

        requested_entry = _positive(decision.entry_price, "entry_price")
        requested_stop = _positive(decision.stop_loss, "stop_loss")
        requested_take = _positive(decision.take_profit, "take_profit")
        requested_qty = _positive(decision.quantity, "quantity")
        leverage = _positive(decision.leverage, "leverage")
        requested_margin = _finite(decision.margin_usdt, "margin_usdt")
        if requested_margin < 0:
            raise ExecutionPlanError("MARGIN_NEGATIVE")

        tick = _positive(market.filters.tick_size, "tick_size")
        step = _positive(
            market.filters.market_lot_step_size
            if entry_type is OrderType.MARKET
            else market.filters.lot_step_size,
            "step_size",
        )
        slip_open = _finite(
            feasibility.slippage_bps if slippage_bps_open is None else slippage_bps_open,
            "slippage_bps_open",
        )
        slip_close = _finite(
            feasibility.slippage_bps if slippage_bps_close is None else slippage_bps_close,
            "slippage_bps_close",
        )
        fee_open = _positive(fee_rate_open, "fee_rate_open")
        fee_close = _positive(fee_rate_close, "fee_rate_close")

        normalized_entry = _entry_price(requested_entry, tick, side, entry_type)
        normalized_stop = _protective_price(requested_stop, tick, side)
        normalized_take = _protective_price(requested_take, tick, side)
        normalized_qty = _floor_step(requested_qty, step)
        if normalized_qty <= 0:
            raise ExecutionPlanError("QUANTITY_BELOW_STEP")
        if normalized_qty < feasibility.min_quantity:
            raise ExecutionPlanError("QUANTITY_BELOW_MIN")
        if normalized_qty > feasibility.max_quantity:
            raise ExecutionPlanError("QUANTITY_ABOVE_MAX")

        if entry_type is OrderType.MARKET:
            reference = _positive(
                market.best_ask if side is OrderSide.LONG else market.best_bid,
                "market_reference_price",
            )
            expected_fill = _adverse_fill(reference, side, tick, slip_open)
            slippage_open = _money(abs(expected_fill - reference) * normalized_qty)
        else:
            expected_fill = normalized_entry
            slippage_open = Decimal("0")
            # A LIMIT proposal is still a valid risk plan even when the
            # exchange would classify it as marketable.  The broker remains
            # the authoritative order-type gate and rejects that order before
            # persistence; keeping plan construction side-effect-free also
            # preserves the meeting's independent risk evidence.

        if expected_fill <= 0:
            raise ExecutionPlanError("FILL_PRICE_INVALID")
        notional = _money(expected_fill * normalized_qty)
        if notional < market.filters.min_notional or notional < feasibility.min_notional:
            raise ExecutionPlanError("NOTIONAL_BELOW_MIN")
        if notional > feasibility.max_notional:
            raise ExecutionPlanError("NOTIONAL_ABOVE_MAX")
        required_margin = _money(notional / leverage, conservative_loss=True)
        normalized_margin = requested_margin.quantize(MONEY_QUANTUM, rounding=ROUND_CEILING)
        if normalized_margin < required_margin:
            raise ExecutionPlanError("MARGIN_BELOW_REQUIRED")
        if leverage < Decimal("1"):
            raise ExecutionPlanError("LEVERAGE_BELOW_MIN")
        if leverage > feasibility.leverage_max:
            raise ExecutionPlanError("LEVERAGE_ABOVE_MAX")
        if normalized_margin > feasibility.margin_max_usdt:
            raise ExecutionPlanError("MARGIN_ABOVE_MAX")

        if side is OrderSide.LONG:
            direction_valid = normalized_stop < normalized_entry < normalized_take
            gross_profit = (normalized_take - normalized_entry) * normalized_qty
            price_loss = (normalized_entry - normalized_stop) * normalized_qty
        else:
            direction_valid = normalized_take < normalized_entry < normalized_stop
            gross_profit = (normalized_entry - normalized_take) * normalized_qty
            price_loss = (normalized_stop - normalized_entry) * normalized_qty
        if not direction_valid:
            raise ExecutionPlanError("PRICE_DIRECTION_INVALID")
        if price_loss <= 0:
            raise ExecutionPlanError("STOP_LOSS_TOO_CLOSE")

        stop_exit = _exit_fill(normalized_stop, side, tick, slip_close)
        take_exit = _exit_fill(normalized_take, side, tick, slip_close)
        close_slippage_loss = _money(abs(stop_exit - normalized_stop) * normalized_qty)
        close_slippage_profit = _money(abs(take_exit - normalized_take) * normalized_qty)
        close_fee_loss = _fee(stop_exit * normalized_qty, fee_close)
        close_fee_profit = _fee(take_exit * normalized_qty, fee_close)
        open_fee = _fee(notional, fee_open)
        total_cost_profit = open_fee + close_fee_profit + slippage_open + close_slippage_profit
        total_cost_loss = open_fee + close_fee_loss + slippage_open + close_slippage_loss
        gross_rr = _ratio(gross_profit / price_loss)
        max_loss_limit = _money(feasibility.max_loss_usdt, conservative_loss=True)
        slippage_close = max(close_slippage_loss, close_slippage_profit)
        # R01：净风险收益委托共享权威函数（与 feasibility 同一实现）
        from paper_mvp.risk_math import compute_net_risk_reward  # noqa: PLC0415

        rr = compute_net_risk_reward(
            side=side.value,
            entry_price=normalized_entry,
            take_profit=normalized_take,
            stop_loss=normalized_stop,
            quantity=normalized_qty,
            fee_rate_open=fee_open,
            fee_rate_reward_exit=(
                fee_rate_reward_exit if fee_rate_reward_exit is not None
                else fee_close
            ),
            fee_rate_loss_exit=(
                fee_rate_loss_exit if fee_rate_loss_exit is not None
                else fee_close
            ),
            slippage_bps_open=slip_open,
            slippage_bps_reward_exit=(
                slippage_bps_reward_exit if slippage_bps_reward_exit is not None
                else slip_close
            ),
            slippage_bps_loss_exit=(
                slippage_bps_loss_exit if slippage_bps_loss_exit is not None
                else slip_close
            ),
            slip_included_in_fill=False,
            # 调用方按 tick 对齐的绝对滑点（共享函数与 plan 精确语义一致）
            reward_exit_slippage_cost_abs=close_slippage_profit,
            loss_exit_slippage_cost_abs=close_slippage_loss,
        )
        net_profit = rr.net_reward
        net_loss = rr.net_loss
        net_rr = rr.net_risk_reward if rr.net_risk_reward is not None else Decimal("0")
        max_loss_passed = net_loss <= max_loss_limit
        net_rr_passed = (
            net_rr >= feasibility.min_risk_reward and net_loss > 0
        )
        utilization = _ratio(net_loss / max_loss_limit) if max_loss_limit > 0 else Decimal("0")

        plan = CanonicalExecutionPlan(
            symbol=market.symbol,
            direction=side,
            entry_type=entry_type,
            requested_entry_price=requested_entry,
            normalized_entry_price=normalized_entry,
            expected_fill_price=expected_fill,
            stop_loss_requested=requested_stop,
            stop_loss_normalized=normalized_stop,
            take_profit_requested=requested_take,
            take_profit_normalized=normalized_take,
            quantity_requested=requested_qty,
            quantity_normalized=normalized_qty,
            leverage=leverage,
            margin_usdt=normalized_margin,
            required_margin_usdt=required_margin,
            notional=notional,
            fee_estimate_open=open_fee,
            fee_estimate_close=max(close_fee_loss, close_fee_profit),
            slippage_estimate_open=slippage_open,
            slippage_estimate_close=slippage_close,
            funding_estimate=_money(_finite(funding_estimate, "funding_estimate")),
            gross_profit_at_tp=_money(gross_profit),
            price_loss_at_sl=_money(price_loss, conservative_loss=True),
            total_cost_if_profit=_money(total_cost_profit),
            total_cost_if_loss=_money(total_cost_loss, conservative_loss=True),
            net_profit_at_tp=net_profit,
            net_loss_at_sl=net_loss,
            gross_reward_risk_ratio=gross_rr,
            net_reward_risk_ratio=net_rr,
            max_loss_limit_usdt=max_loss_limit,
            leverage_limit=_money(feasibility.leverage_max),
            margin_limit_usdt=_money(feasibility.margin_max_usdt),
            min_net_reward_risk=_ratio(feasibility.min_risk_reward),
            max_loss_utilization=utilization,
            max_loss_passed=max_loss_passed,
            net_reward_risk_passed=net_rr_passed,
            snapshot_id=str(decision.snapshot_id),
            state_version=int(decision.state_version),
            calculation_version=CALCULATION_VERSION,
            quantization_version=QUANTIZATION_VERSION,
            plan_hash="0" * 64,
        )
        plan = plan.model_copy(update={"plan_hash": _plan_hash(plan)})
        return plan


# Stable public name used by the provider-neutral orchestration layer.  Keep
# the calculation implementation in one place so callers cannot drift into a
# second normalization or risk formula.
build_canonical_execution_plan = calculate_canonical_execution_plan


def validate_canonical_execution_plan(
    plan: CanonicalExecutionPlan,
    decision: Any,
    market: SymbolMarketData,
    feasibility: FeasibilityDomain,
    *,
    available_usdt: Decimal | None = None,
    fee_rate_open: Decimal = Decimal("0.0004"),
    fee_rate_close: Decimal = Decimal("0.0004"),
    slippage_bps_open: Decimal | None = None,
    slippage_bps_close: Decimal | None = None,
) -> tuple[bool, str]:
    """Recalculate and compare the immutable plan immediately before execution."""

    try:
        if _plan_hash(plan) != plan.plan_hash:
            return False, "EXECUTION_PLAN_HASH_INVALID"
        expected = calculate_canonical_execution_plan(
            decision,
            market,
            feasibility,
            fee_rate_open=fee_rate_open,
            fee_rate_close=fee_rate_close,
            slippage_bps_open=slippage_bps_open,
            slippage_bps_close=slippage_bps_close,
        )
    except ExecutionPlanError as exc:
        return False, exc.code
    if expected.plan_hash != plan.plan_hash:
        return False, "EXECUTION_PLAN_PARAMETER_DRIFT"
    if available_usdt is not None and plan.margin_usdt + plan.fee_estimate_open > available_usdt:
        return False, "MARGIN_EXHAUSTED"
    if not plan.max_loss_passed:
        return False, "MAX_LOSS_EXCEEDED"
    if not plan.net_reward_risk_passed:
        return False, "NET_RISK_REWARD_BELOW_MIN"
    return True, ""


def decision_from_execution_plan(decision: Any, plan: CanonicalExecutionPlan) -> Any:
    """Return the execution DTO with only canonical financial values."""

    return decision.model_copy(
        update={
            "entry_price": plan.normalized_entry_price,
            "stop_loss": plan.stop_loss_normalized,
            "take_profit": plan.take_profit_normalized,
            "quantity": plan.quantity_normalized,
            "margin_usdt": plan.margin_usdt,
        }
    )
