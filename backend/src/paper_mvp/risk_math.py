"""Offline demo: original pure Decimal risk arithmetic only; no runtime policy or credential code."""
from __future__ import annotations
from dataclasses import dataclass
from decimal import Decimal

_MAKER_FEE_RATE = Decimal("0.0004")      # 冻结的 Paper 模拟政策（非真实账户费率）


_TAKER_FEE_RATE = Decimal("0.0004")


_SLIPPAGE_BPS = Decimal("5")             # 0.05 %


_MIN_RISK_REWARD = Decimal("1.5")


_MONEY_QUANTUM = Decimal("0.01")


_FEE_QUANTUM = Decimal("0.0001")   # 费用精度与 execution_plan._fee 一致（D 统一）


class EquityNotTrustedError(ValueError):
    """权益不可信（None / 非有限 / <=0）→ 拒绝开仓，不得回落默认 200U。"""


def compute_effective_max_loss_usdt(
    *,
    equity_usdt: Any,
    max_loss_ratio: Decimal = _MAX_LOSS_RATIO,
    max_loss_absolute_cap_usdt: Decimal = _MAX_LOSS_ABSOLUTE_CAP_USDT,
) -> Decimal:
    """S3 权威单笔最大亏损上限（唯一实现，feasibility 与 execution plan 共用）。

    effective = min(equity × ratio, absolute_cap)，保守向下取整到分。
    权益不可信时抛 EquityNotTrustedError —— 不得使用默认 200U 继续。
    """
    if equity_usdt is None:
        raise EquityNotTrustedError("EQUITY_NOT_TRUSTED:NONE")
    try:
        equity = Decimal(str(equity_usdt))
    except (ArithmeticError, TypeError, ValueError) as exc:
        raise EquityNotTrustedError(f"EQUITY_NOT_TRUSTED:UNPARSEABLE:{equity_usdt!r}") from exc
    if not equity.is_finite():
        raise EquityNotTrustedError("EQUITY_NOT_TRUSTED:NON_FINITE")
    if equity <= 0:
        raise EquityNotTrustedError("EQUITY_NOT_TRUSTED:NOT_POSITIVE")
    ratio = Decimal(str(max_loss_ratio))
    cap = Decimal(str(max_loss_absolute_cap_usdt))
    if ratio < 0 or cap < 0:
        raise ValueError("MAX_LOSS_POLICY_NEGATIVE")
    from decimal import ROUND_FLOOR
    ratio_limit = (equity * ratio).quantize(_MONEY_QUANTUM, ROUND_FLOOR)
    abs_limit = cap.quantize(_MONEY_QUANTUM, ROUND_FLOOR)
    return min(ratio_limit, abs_limit)


@dataclass(frozen=True, slots=True)
class NetRiskReward:
    """同一笔交易的权威净风险收益结果（全部 Decimal）。"""

    side: str                       # LONG / SHORT
    gross_reward: Decimal
    gross_loss: Decimal
    entry_notional: Decimal
    reward_exit_notional: Decimal
    loss_exit_notional: Decimal
    entry_fee: Decimal
    reward_exit_fee: Decimal
    loss_exit_fee: Decimal
    entry_slippage_cost: Decimal
    reward_exit_slippage_cost: Decimal
    loss_exit_slippage_cost: Decimal
    net_reward: Decimal
    net_loss: Decimal
    net_risk_reward: Decimal | None  # None = net_loss<=0（fail closed）
    slip_included_in_fill: bool      # False=方案 B（gross 未滑点，成本单列）

    def to_dict(self) -> dict[str, str | None]:
        def _s(v: Decimal | None) -> str | None:
            return None if v is None else format(v, "f")

        return {
            "side": self.side,
            "gross_reward": _s(self.gross_reward),
            "gross_loss": _s(self.gross_loss),
            "entry_notional": _s(self.entry_notional),
            "reward_exit_notional": _s(self.reward_exit_notional),
            "loss_exit_notional": _s(self.loss_exit_notional),
            "entry_fee": _s(self.entry_fee),
            "reward_exit_fee": _s(self.reward_exit_fee),
            "loss_exit_fee": _s(self.loss_exit_fee),
            "entry_slippage_cost": _s(self.entry_slippage_cost),
            "reward_exit_slippage_cost": _s(self.reward_exit_slippage_cost),
            "loss_exit_slippage_cost": _s(self.loss_exit_slippage_cost),
            "net_reward": _s(self.net_reward),
            "net_loss": _s(self.net_loss),
            "net_risk_reward": _s(self.net_risk_reward),
            "slip_included_in_fill": self.slip_included_in_fill,
        }


def _fee(notional: Decimal, rate: Decimal) -> Decimal:
    return (notional * rate).quantize(_FEE_QUANTUM)


def compute_net_risk_reward(
    *,
    side: str,
    entry_price: Decimal,
    take_profit: Decimal,
    stop_loss: Decimal,
    quantity: Decimal,
    fee_rate_open: Decimal = _MAKER_FEE_RATE,
    fee_rate_reward_exit: Decimal = _TAKER_FEE_RATE,
    fee_rate_loss_exit: Decimal = _TAKER_FEE_RATE,
    slippage_bps_open: Decimal = _SLIPPAGE_BPS,
    slippage_bps_reward_exit: Decimal = _SLIPPAGE_BPS,
    slippage_bps_loss_exit: Decimal = _SLIPPAGE_BPS,
    slip_included_in_fill: bool = False,
    reward_exit_slippage_cost_abs: Decimal | None = None,
    loss_exit_slippage_cost_abs: Decimal | None = None,
) -> NetRiskReward:
    """唯一权威净 RR 计算（纯函数）。

    语义（方案 B，默认）：gross 基于未滑点参考价，滑点成本单列 —— 每个成本
    项在每条路径恰好计一次，禁止双重计费（fill 已含滑点时必须传
    slip_included_in_fill=True，此时滑点成本为 0）。

    reward_exit_slippage_cost_abs / loss_exit_slippage_cost_abs：调用方（如
    execution plan）已按 tick 对齐计算好**绝对滑点成本**时传入，覆盖名义
    滑点（保证共享函数与 plan 精确语义一致）。
    """
    side = str(side).upper()
    if side not in ("LONG", "SHORT"):
        raise ValueError(f"invalid side: {side}")
    q = Decimal(quantity)
    entry = Decimal(entry_price)
    take = Decimal(take_profit)
    stop = Decimal(stop_loss)
    if q <= 0 or entry <= 0 or take <= 0 or stop <= 0:
        raise ValueError("prices/quantity must be positive")

    if side == "LONG":
        if not (stop < entry < take):
            raise ValueError("PRICE_DIRECTION_INVALID_LONG")
        gross_reward = (take - entry) * q
        gross_loss = (entry - stop) * q
    else:
        if not (take < entry < stop):
            raise ValueError("PRICE_DIRECTION_INVALID_SHORT")
        gross_reward = (entry - take) * q
        gross_loss = (stop - entry) * q

    entry_notional = (entry * q).quantize(_MONEY_QUANTUM)
    reward_exit_notional = (take * q).quantize(_MONEY_QUANTUM)
    loss_exit_notional = (stop * q).quantize(_MONEY_QUANTUM)

    entry_fee = _fee(entry_notional, fee_rate_open)
    reward_exit_fee = _fee(reward_exit_notional, fee_rate_reward_exit)
    loss_exit_fee = _fee(loss_exit_notional, fee_rate_loss_exit)

    slip_dec = lambda bps: bps / Decimal("10000")  # noqa: E731
    if slip_included_in_fill:
        # 方案 A：fill 已含滑点 → 不得再独立计滑点（防双重计费）
        entry_slip = reward_slip = loss_slip = Decimal("0")
    else:
        # 方案 B：gross 基于未滑点参考价，滑点成本单列；
        # 调用方提供绝对滑点成本时覆盖名义滑点（tick 对齐精确语义）。
        entry_slip = (entry_notional * slip_dec(slippage_bps_open)).quantize(_MONEY_QUANTUM)
        if reward_exit_slippage_cost_abs is not None:
            reward_slip = Decimal(reward_exit_slippage_cost_abs)
        else:
            reward_slip = (
                reward_exit_notional * slip_dec(slippage_bps_reward_exit)
            ).quantize(_MONEY_QUANTUM)
        if loss_exit_slippage_cost_abs is not None:
            loss_slip = Decimal(loss_exit_slippage_cost_abs)
        else:
            loss_slip = (
                loss_exit_notional * slip_dec(slippage_bps_loss_exit)
            ).quantize(_MONEY_QUANTUM)

    entry_path_cost = entry_fee + entry_slip
    profit_exit_cost = reward_exit_fee + reward_slip
    loss_exit_cost = loss_exit_fee + loss_slip

    net_reward = (gross_reward - entry_path_cost - profit_exit_cost).quantize(
        _MONEY_QUANTUM
    )
    net_loss = (gross_loss + entry_path_cost + loss_exit_cost).quantize(_MONEY_QUANTUM)

    if net_loss <= 0:
        net_rr: Decimal | None = None  # fail closed：0 亏损不可除
    else:
        net_rr = (net_reward / net_loss).quantize(Decimal("0.000001"))

    return NetRiskReward(
        side=side,
        gross_reward=gross_reward.quantize(_MONEY_QUANTUM),
        gross_loss=gross_loss.quantize(_MONEY_QUANTUM),
        entry_notional=entry_notional,
        reward_exit_notional=reward_exit_notional,
        loss_exit_notional=loss_exit_notional,
        entry_fee=entry_fee,
        reward_exit_fee=reward_exit_fee,
        loss_exit_fee=loss_exit_fee,
        entry_slippage_cost=entry_slip,
        reward_exit_slippage_cost=reward_slip,
        loss_exit_slippage_cost=loss_slip,
        net_reward=net_reward,
        net_loss=net_loss,
        net_risk_reward=net_rr,
        slip_included_in_fill=slip_included_in_fill,
    )


def net_rr_passes(
    rr: NetRiskReward, *, min_risk_reward: Decimal = _MIN_RISK_REWARD
) -> bool:
    """净 RR 门禁（zero/negative 净收益或净 RR 不足 → 拒绝）。"""
    if rr.net_risk_reward is None:
        return False
    if rr.net_reward <= 0:
        return False
    return rr.net_risk_reward >= min_risk_reward

