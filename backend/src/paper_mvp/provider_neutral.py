"""Provider-neutral structured contracts for the Stage 7.2 gate.

The function name and ``result_type`` are the discriminators.  Every result
branch has its own closed object shape; no branch uses optional trade fields or
``object | string | null`` unions.  Vendor adapters may normalize transport
details, but they must pass one of these models before the meeting layer sees
the result.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from hashlib import sha256
from typing import Any, ClassVar, Literal, Mapping, Protocol

from pydantic import Field, ValidationInfo, field_validator, model_validator

from paper_mvp.models import StrictFinancialModel


PROVIDER_NEUTRAL_SCHEMA_VERSION = "stage7.2-provider-neutral-v1"


class NeutralContractError(ValueError):
    """A provider result failed the local neutral contract."""

    def __init__(self, code: str, detail: str = "") -> None:
        self.code = code
        self.detail = detail
        super().__init__(f"{code}{':' + detail if detail else ''}")


class _NeutralModel(StrictFinancialModel):
    decimal_fields: ClassVar[frozenset[str]] = frozenset()
    integer_fields: ClassVar[frozenset[str]] = frozenset({"state_version"})

    @field_validator("*", mode="before")
    @classmethod
    def reject_implicit_financial_coercion(cls, value: Any, info: ValidationInfo) -> Any:
        name = info.field_name
        if name in cls.decimal_fields and isinstance(value, (str, float, bool)):
            raise ValueError("JSON number required")
        if name in cls.integer_fields and type(value) is not int:
            raise ValueError("JSON integer required")
        return value


class NonExecutableClosestAction(_NeutralModel):
    decision: Literal["OPEN"]
    status: Literal["OBSERVE_ONLY"]
    non_executable: Literal[True]


class AMarketHold(_NeutralModel):
    result_type: Literal["A_MARKET_HOLD"]
    schema_version: Literal[PROVIDER_NEUTRAL_SCHEMA_VERSION]
    snapshot_id: str = Field(min_length=1, max_length=300)
    state_version: int = Field(ge=0)
    hold_reason_code: Literal[
        "NO_CLEAR_EDGE",
        "DATA_INSUFFICIENT",
        "RISK_UNACCEPTABLE",
        "STATE_ACTION_UNAVAILABLE",
    ]
    missing_conditions: tuple[str, ...] = Field(min_length=1, max_length=20)
    closest_action: NonExecutableClosestAction
    market_summary: str = Field(min_length=1, max_length=2000)


class AMarketCandidate(_NeutralModel):
    decimal_fields: ClassVar[frozenset[str]] = frozenset(
        {
            "entry_price",
            "stop_loss",
            "take_profit",
            "leverage",
            "margin_usdt",
            "quantity",
            "notional",
            "confidence",
        }
    )
    integer_fields: ClassVar[frozenset[str]] = frozenset({"state_version", "valid_hours"})

    result_type: Literal["A_MARKET_CANDIDATE"]
    schema_version: Literal[PROVIDER_NEUTRAL_SCHEMA_VERSION]
    snapshot_id: str = Field(min_length=1, max_length=300)
    state_version: int = Field(ge=0)
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    direction: Literal["LONG", "SHORT"]
    entry_type: Literal["MARKET", "LIMIT"]
    entry_price: Decimal = Field(gt=0)
    stop_loss: Decimal = Field(gt=0)
    take_profit: Decimal = Field(gt=0)
    leverage: Decimal = Field(gt=0, le=5)
    margin_usdt: Decimal = Field(gt=0)
    quantity: Decimal = Field(gt=0)
    notional: Decimal = Field(gt=0)
    valid_hours: int = Field(ge=1, le=24)
    confidence: Decimal = Field(ge=0, le=1)
    reason: str = Field(min_length=1, max_length=1000)
    market_summary: str = Field(min_length=1, max_length=2000)
    evidence: tuple[str, ...] = Field(min_length=1, max_length=20)


class BRiskApprove(_NeutralModel):
    decimal_fields: ClassVar[frozenset[str]] = frozenset({"net_risk_usdt", "risk_reward_ratio"})

    result_type: Literal["B_RISK_APPROVE"]
    schema_version: Literal[PROVIDER_NEUTRAL_SCHEMA_VERSION]
    snapshot_id: str = Field(min_length=1, max_length=300)
    state_version: int = Field(ge=0)
    hard_risk_failure: Literal[False]
    risk_flags: tuple[str, ...] = Field(min_length=0, max_length=30)
    review_reason: str = Field(min_length=1, max_length=2000)
    net_risk_usdt: Decimal = Field(ge=0)
    risk_reward_ratio: Decimal = Field(ge=0)
    model_observations: tuple[str, ...] = Field(default=(), max_length=30)

    @model_validator(mode="after")
    def no_hard_failure_on_approval(self) -> "BRiskApprove":
        hard_flags = {
            "MAX_LOSS",
            "MAX_LOSS_EXCEEDED",
            "RISK_REWARD_BELOW_MIN",
            "NET_RISK_REWARD_BELOW_MIN",
        }
        if self.hard_risk_failure or hard_flags.intersection(self.risk_flags):
            raise ValueError("B_RISK_APPROVE cannot contain a hard-risk failure")
        return self


class BRiskReject(_NeutralModel):
    decimal_fields: ClassVar[frozenset[str]] = frozenset(
        {"calculated_value", "configured_limit"}
    )

    result_type: Literal["B_RISK_REJECT"]
    schema_version: Literal[PROVIDER_NEUTRAL_SCHEMA_VERSION]
    snapshot_id: str = Field(min_length=1, max_length=300)
    state_version: int = Field(ge=0)
    hard_risk_failure: Literal[True]
    risk_flags: tuple[str, ...] = Field(min_length=1, max_length=30)
    review_reason: str = Field(min_length=1, max_length=2000)
    reason_code: str = Field(min_length=1, max_length=100)
    calculated_value: Decimal = Field(ge=0)
    configured_limit: Decimal = Field(ge=0)
    calculation_basis: str = Field(min_length=1, max_length=2000)
    model_observations: tuple[str, ...] = Field(default=(), max_length=30)


class BRiskHold(_NeutralModel):
    result_type: Literal["B_RISK_HOLD"]
    schema_version: Literal[PROVIDER_NEUTRAL_SCHEMA_VERSION]
    snapshot_id: str = Field(min_length=1, max_length=300)
    state_version: int = Field(ge=0)
    hard_risk_failure: Literal[False]
    hold_reason_code: Literal[
        "DATA_INSUFFICIENT",
        "RISK_UNCERTAIN",
        "STALE_MARKET",
        "STATE_ACTION_UNAVAILABLE",
    ]
    missing_conditions: tuple[str, ...] = Field(min_length=1, max_length=20)
    review_reason: str = Field(min_length=1, max_length=2000)
    model_observations: tuple[str, ...] = Field(default=(), max_length=30)


class CFinalHold(_NeutralModel):
    result_type: Literal["C_FINAL_HOLD"]
    schema_version: Literal[PROVIDER_NEUTRAL_SCHEMA_VERSION]
    snapshot_id: str = Field(min_length=1, max_length=300)
    state_version: int = Field(ge=0)
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    hold_reason_code: Literal[
        "NO_CLEAR_EDGE",
        "DATA_INSUFFICIENT",
        "RISK_UNACCEPTABLE",
        "STATE_ACTION_UNAVAILABLE",
        "RISK_REVIEW_REJECTED",
    ]
    missing_conditions: tuple[str, ...] = Field(min_length=1, max_length=30)
    closest_action: NonExecutableClosestAction
    reason: str = Field(min_length=1, max_length=2000)


class CFinalReject(_NeutralModel):
    result_type: Literal["C_FINAL_REJECT"]
    schema_version: Literal[PROVIDER_NEUTRAL_SCHEMA_VERSION]
    snapshot_id: str = Field(min_length=1, max_length=300)
    state_version: int = Field(ge=0)
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    rejection_code: Literal[
        "RISK_REVIEW_REJECTED",
        "FEASIBILITY_REJECTED",
        "STATE_ACTION_REJECTED",
        "DATA_REJECTED",
    ]
    reason: str = Field(min_length=1, max_length=2000)


class CFinalOpen(_NeutralModel):
    decimal_fields: ClassVar[frozenset[str]] = frozenset(
        {
            "entry_price",
            "stop_loss",
            "take_profit",
            "leverage",
            "margin_usdt",
            "quantity",
            "confidence",
        }
    )
    integer_fields: ClassVar[frozenset[str]] = frozenset({"state_version", "valid_hours"})

    result_type: Literal["C_FINAL_OPEN"]
    schema_version: Literal[PROVIDER_NEUTRAL_SCHEMA_VERSION]
    snapshot_id: str = Field(min_length=1, max_length=300)
    state_version: int = Field(ge=0)
    symbol: Literal["BTCUSDT", "ETHUSDT"]
    direction: Literal["LONG", "SHORT"]
    entry_type: Literal["MARKET", "LIMIT"]
    entry_price: Decimal = Field(gt=0)
    stop_loss: Decimal = Field(gt=0)
    take_profit: Decimal = Field(gt=0)
    leverage: Decimal = Field(gt=0, le=5)
    margin_usdt: Decimal = Field(gt=0)
    quantity: Decimal = Field(gt=0)
    valid_hours: int = Field(ge=1, le=24)
    confidence: Decimal = Field(ge=0, le=1)
    reason: str = Field(min_length=1, max_length=2000)


NeutralResult = (
    AMarketHold
    | AMarketCandidate
    | BRiskApprove
    | BRiskReject
    | BRiskHold
    | CFinalHold
    | CFinalReject
    | CFinalOpen
)


@dataclass(frozen=True, slots=True)
class NeutralToolContract:
    role: str
    name: str
    result_type: str
    description: str
    model: type[_NeutralModel]


_CONTRACTS: tuple[NeutralToolContract, ...] = (
    NeutralToolContract("A", "submit_market_hold", "A_MARKET_HOLD", "Submit one explicit market HOLD.", AMarketHold),
    NeutralToolContract("A", "submit_market_candidate", "A_MARKET_CANDIDATE", "Submit one complete best market candidate.", AMarketCandidate),
    NeutralToolContract("B", "submit_risk_approve", "B_RISK_APPROVE", "Approve the candidate after risk review.", BRiskApprove),
    NeutralToolContract("B", "submit_risk_reject", "B_RISK_REJECT", "Reject the candidate for a hard risk failure.", BRiskReject),
    NeutralToolContract("B", "submit_risk_hold", "B_RISK_HOLD", "Hold because risk evidence is insufficient.", BRiskHold),
    NeutralToolContract("C", "submit_final_hold", "C_FINAL_HOLD", "Submit a final non-executable HOLD.", CFinalHold),
    NeutralToolContract("C", "submit_final_reject", "C_FINAL_REJECT", "Submit a final rejection.", CFinalReject),
    NeutralToolContract("C", "submit_final_open", "C_FINAL_OPEN", "Submit one complete final OPEN candidate.", CFinalOpen),
)


def contracts_for_role(role: str) -> tuple[NeutralToolContract, ...]:
    role = role.upper()
    if role not in {"A", "B", "C"}:
        raise ValueError(f"unsupported provider-neutral role: {role}")
    return tuple(item for item in _CONTRACTS if item.role == role)


def allowed_tool_names(role: str) -> frozenset[str]:
    return frozenset(item.name for item in contracts_for_role(role))


def _schema_without_vendor_extensions(value: Any, definitions: Mapping[str, Any] | None = None) -> Any:
    """Project Pydantic output to the small, non-strict tool subset.

    The full Pydantic schema remains authoritative locally.  The transport
    schema deliberately removes ranges, string-length hints, const/ref
    extensions and other server-sensitive annotations; local validation still
    enforces every one of those constraints after the response returns.
    """

    if definitions is None and isinstance(value, dict):
        definitions = value.get("$defs", {})
    if isinstance(value, list):
        return [_schema_without_vendor_extensions(item, definitions) for item in value]
    if not isinstance(value, dict):
        return value
    reference = value.get("$ref")
    if isinstance(reference, str) and reference.startswith("#/$defs/") and definitions:
        target = definitions.get(reference.rsplit("/", 1)[-1])
        if isinstance(target, dict):
            return _schema_without_vendor_extensions(target, definitions)
    if "anyOf" in value and isinstance(value["anyOf"], list):
        number = next(
            (
                item
                for item in value["anyOf"]
                if isinstance(item, dict) and item.get("type") == "number"
            ),
            None,
        )
        if number is not None:
            return {"type": "number"}
    result: dict[str, Any] = {}
    if isinstance(value.get("const"), (str, int, float, bool)):
        result["enum"] = [value["const"]]
    for key in ("type", "enum", "items", "properties", "required", "additionalProperties"):
        if key not in value or key == "enum" and "enum" in result:
            continue
        if key == "properties" and isinstance(value[key], dict):
            result[key] = {
                name: _schema_without_vendor_extensions(item, definitions)
                for name, item in value[key].items()
            }
        else:
            result[key] = _schema_without_vendor_extensions(value[key], definitions)
    if result.get("type") == "object" or "properties" in result:
        properties = result.get("properties", {})
        result["additionalProperties"] = False
        result["required"] = list(properties) if isinstance(properties, dict) else []
    return result


def schema_for_tool(tool_name: str) -> dict[str, Any]:
    contract = next((item for item in _CONTRACTS if item.name == tool_name), None)
    if contract is None:
        raise ValueError(f"unsupported provider-neutral tool: {tool_name}")
    return _schema_without_vendor_extensions(contract.model.model_json_schema())


def tool_definition(tool_name: str) -> dict[str, Any]:
    contract = next((item for item in _CONTRACTS if item.name == tool_name), None)
    if contract is None:
        raise ValueError(f"unsupported provider-neutral tool: {tool_name}")
    # This is intentionally non-strict.  The server only transports one
    # function result; the authoritative contract is enforced locally.
    return {
        "type": "function",
        "function": {
            "name": contract.name,
            "description": contract.description,
            "parameters": schema_for_tool(contract.name),
        },
    }


def response_contract_for_role(role: str) -> dict[str, Any]:
    # DeepSeek V4 thinking mode accepts function tools but rejects forcing
    # tool_choice on some deployments.  The prompt requires one of the
    # mutually exclusive functions; the local parser then fail-closes on zero
    # or multiple tool calls.  This keeps the production wire mode non-strict
    # while preserving the one-result business contract locally.
    return {"tools": [tool_definition(item.name) for item in contracts_for_role(role)]}


def _error_paths(exc: Exception) -> str:
    values = getattr(exc, "errors", lambda: ())()
    paths: list[str] = []
    for item in values:
        if not isinstance(item, dict):
            continue
        loc = item.get("loc", ())
        path = "$" + "".join(
            f"[{part}]" if isinstance(part, int) else f".{part}" for part in loc
        )
        paths.append(f"{path}:{item.get('type', 'invalid')}")
    return ";".join(paths[:8]) or "unknown"


def _strip_code_fence(value: str) -> str:
    text = value.strip()
    if text.startswith("```") and text.endswith("```"):
        lines = text.splitlines()
        if len(lines) >= 2:
            return "\n".join(lines[1:-1]).strip()
    return text


def _normalize_explicit_enums(payload: dict[str, Any]) -> dict[str, Any]:
    normalized = dict(payload)
    for key in ("result_type", "symbol", "direction", "entry_type"):
        value = normalized.get(key)
        if isinstance(value, str):
            normalized[key] = value.upper()
    closest = normalized.get("closest_action")
    if isinstance(closest, dict):
        closest_copy = dict(closest)
        for key in ("decision", "status"):
            if isinstance(closest_copy.get(key), str):
                closest_copy[key] = closest_copy[key].upper()
        normalized["closest_action"] = closest_copy
    return normalized


def validate_tool_arguments(
    role: str,
    tool_name: str | None,
    raw_arguments: str | Mapping[str, Any],
    *,
    expected_snapshot_id: str,
    expected_state_version: int,
) -> NeutralResult:
    """Parse and validate a single vendor result without semantic coercion."""

    if tool_name is None or tool_name not in allowed_tool_names(role):
        raise NeutralContractError("INVALID_TOOL_SELECTION")
    if isinstance(raw_arguments, str):
        text = _strip_code_fence(raw_arguments)
        if not text:
            raise NeutralContractError("EMPTY_TOOL_ARGUMENTS")
        try:
            payload = json.loads(text, parse_float=Decimal)
        except (TypeError, ValueError):
            raise NeutralContractError("INVALID_JSON") from None
    elif isinstance(raw_arguments, Mapping):
        payload = dict(raw_arguments)
    else:
        raise NeutralContractError("TOOL_ARGUMENT_OBJECT_REQUIRED")
    if not isinstance(payload, dict):
        raise NeutralContractError("TOOL_ARGUMENT_OBJECT_REQUIRED")
    payload = _normalize_explicit_enums(payload)
    contract = next(item for item in _CONTRACTS if item.name == tool_name)
    try:
        result = contract.model.model_validate(payload)
    except Exception as exc:
        raise NeutralContractError("SCHEMA_VALIDATION_FAILED", _error_paths(exc)) from None
    if result.snapshot_id != expected_snapshot_id:
        raise NeutralContractError("SNAPSHOT_ID_MISMATCH")
    if result.state_version != expected_state_version:
        raise NeutralContractError("STATE_VERSION_MISMATCH")
    return result  # type: ignore[return-value]


def arguments_hash(raw_arguments: str | Mapping[str, Any]) -> str:
    if isinstance(raw_arguments, str):
        value = raw_arguments.encode("utf-8")
    else:
        value = json.dumps(raw_arguments, sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")
    return sha256(value).hexdigest()


@dataclass(frozen=True, slots=True)
class ProviderRequestMetadata:
    provider: str
    model: str
    role: str
    mode: str
    endpoint: str
    request_id: str | None
    request_started_at: str
    request_finished_at: str
    latency_ms: int | None
    finish_reason: str | None
    input_tokens: int | None
    output_tokens: int | None
    reasoning_tokens: int | None
    cache_hit_tokens: int | None
    retry_index: int
    request_status: str
    schema_version: str
    tool_name: str | None = None
    arguments_hash: str | None = None
    estimated_cost: str | None = None
    role_alias: str | None = None
    model_snapshot: str | None = None
    provider_adapter_version: str | None = None
    transport_status: str | None = None
    """Transport-layer outcome, independent of business contract validity.

    ``request_status`` answers "did this call produce a usable business result?"
    ``transport_status`` answers "did bytes successfully travel to and from the
    provider?".  A contract failure (TRUNCATED / INVALID_TOOL_SELECTION / ...)
    has ``transport_status == "COMPLETED"`` but ``request_status == <code>``.
    Never collapse the two: doing so is exactly the audit misreport this field
    was introduced to eliminate.
    """

    def as_dict(self) -> dict[str, Any]:
        return {
            "provider": self.provider,
            "model": self.model,
            "role": self.role,
            "mode": self.mode,
            "endpoint": self.endpoint,
            "request_id": self.request_id,
            "request_started_at": self.request_started_at,
            "request_finished_at": self.request_finished_at,
            "latency_ms": self.latency_ms,
            "finish_reason": self.finish_reason,
            "input_tokens": self.input_tokens,
            "output_tokens": self.output_tokens,
            "reasoning_tokens": self.reasoning_tokens,
            "cache_hit_tokens": self.cache_hit_tokens,
            "retry_index": self.retry_index,
            "request_status": self.request_status,
            "transport_status": self.transport_status,
            "schema_version": self.schema_version,
            "tool_name": self.tool_name,
            "arguments_hash": self.arguments_hash,
            "estimated_cost": self.estimated_cost,
            "role_alias": self.role_alias,
            "model_snapshot": self.model_snapshot,
            "provider_adapter_version": self.provider_adapter_version,
        }


@dataclass(frozen=True, slots=True)
class StructuredAgentResult:
    result: NeutralResult
    metadata: ProviderRequestMetadata


class AgentProvider(Protocol):
    provider_name: str

    def status(self) -> dict[str, Any]: ...

    async def complete(self, request: "AgentRequest") -> StructuredAgentResult: ...


@dataclass(frozen=True, slots=True)
class AgentRequest:
    role: str
    model: str
    messages: tuple[dict[str, str], ...]
    snapshot_id: str
    state_version: int
    retry_index: int = 0
    validation_errors: tuple[str, ...] = ()


class ProviderError(RuntimeError):
    """Vendor-independent, non-secret provider failure."""

    def __init__(self, code: str, metadata: ProviderRequestMetadata | None = None) -> None:
        self.code = code
        self.metadata = metadata
        super().__init__(code)


@dataclass(slots=True)
class ProviderBudget:
    limit: int = 24
    calls: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    reasoning_tokens: int = 0
    cache_hit_tokens: int = 0

    def reserve(self) -> bool:
        if self.calls >= self.limit:
            return False
        self.calls += 1
        return True

    def record(self, metadata: ProviderRequestMetadata) -> None:
        self.input_tokens += metadata.input_tokens or 0
        self.output_tokens += metadata.output_tokens or 0
        self.reasoning_tokens += metadata.reasoning_tokens or 0
        self.cache_hit_tokens += metadata.cache_hit_tokens or 0


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()
