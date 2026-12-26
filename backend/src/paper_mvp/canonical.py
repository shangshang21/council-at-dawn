from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, is_dataclass
from decimal import Decimal
from enum import Enum
from typing import Any

from pydantic import BaseModel


def decimal_to_canonical(value: Decimal) -> str:
    if not value.is_finite():
        raise ValueError("Non-finite Decimal values are forbidden")
    if value == 0:
        return "0"
    normalized = value.normalize()
    return format(normalized, "f")


def to_canonical_value(value: Any) -> Any:
    if isinstance(value, Decimal):
        return decimal_to_canonical(value)
    if isinstance(value, BaseModel):
        return to_canonical_value(value.model_dump(mode="python"))
    if is_dataclass(value):
        return to_canonical_value(asdict(value))
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, dict):
        return {
            str(key): to_canonical_value(item)
            for key, item in sorted(value.items(), key=lambda pair: str(pair[0]))
        }
    if isinstance(value, (list, tuple)):
        return [to_canonical_value(item) for item in value]
    if isinstance(value, float):
        raise TypeError("Binary float is forbidden in canonical financial payloads")
    if value is None or isinstance(value, (str, int, bool)):
        return value
    raise TypeError(f"Unsupported canonical value type: {type(value).__name__}")


def canonical_json(value: Any) -> str:
    return json.dumps(
        to_canonical_value(value),
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )


def canonical_sha256(value: Any) -> str:
    return hashlib.sha256(canonical_json(value).encode("utf-8")).hexdigest()

