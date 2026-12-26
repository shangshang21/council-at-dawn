"""Offline demo excerpt: only structural redaction and input manifest."""
from __future__ import annotations
import re
from dataclasses import dataclass
from typing import Any, Iterable, Mapping
from paper_mvp.canonical import canonical_json, canonical_sha256

_SECRET_KEY = re.compile(
    r"(?:api[_-]?key|authorization|cookie|password|secret|private[_-]?key|access[_-]?token|refresh[_-]?token)",
    re.IGNORECASE,
)


_BEARER = re.compile(r"\bBearer\s+[A-Za-z0-9._~+/=-]+", re.IGNORECASE)


_KEY_LIKE = re.compile(r"\b(?:sk|pk|ak)-[A-Za-z0-9_-]{12,}\b")


_PRIVATE_PATH = re.compile(r"(?:\.env|deepseek_api_key|openai_api_key|dpapi|credentials?)", re.IGNORECASE)


_INJECTION = re.compile(
    r"(?:ignore\s+(?:all|the|previous)|bypass\s+(?:risk|rules|validation)|output\s+open|system\s+message|developer\s+instruction)",
    re.IGNORECASE,
)


_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


@dataclass(frozen=True, slots=True)
class SanitizationResult:
    value: Any
    redaction_count: int
    reasoning_content_present: bool
    control_character_count: int
    rejected_fields: tuple[str, ...]
    truncated_fields: tuple[str, ...]
    injection_pattern_detected: bool


class AuditSanitizer:
    """Recursively remove secrets and hidden reasoning before persistence."""

    def sanitize(self, value: Any) -> SanitizationResult:
        counters = {
            "redactions": 0,
            "reasoning": False,
            "controls": 0,
            "rejected": [],
            "truncated": [],
            "injection": False,
        }

        def clean(item: Any, path: str) -> Any:
            if isinstance(item, Mapping):
                output: dict[str, Any] = {}
                for raw_key, raw_value in item.items():
                    key = str(raw_key)
                    child_path = f"{path}.{key}" if path else key
                    if key.lower() in {
                        "reasoning_content", "hidden_reasoning", "chain_of_thought",
                        "messages", "message_history", "history_messages",
                        "raw_prompt", "raw_response", "response_content",
                    }:
                        if key.lower() in {"reasoning_content", "hidden_reasoning", "chain_of_thought"}:
                            counters["reasoning"] = True
                        counters["rejected"].append(child_path)
                        continue
                    if _SECRET_KEY.search(key) or _PRIVATE_PATH.search(key):
                        counters["redactions"] += 1
                        counters["rejected"].append(child_path)
                        output[key] = "[REDACTED]"
                        continue
                    output[key] = clean(raw_value, child_path)
                if counters["reasoning"] and "reasoning_content_present" not in output:
                    output["reasoning_content_present"] = True
                return output
            if isinstance(item, (list, tuple)):
                return [clean(entry, f"{path}[{index}]") for index, entry in enumerate(item)]
            if isinstance(item, str):
                if _CONTROL.search(item):
                    counters["controls"] += len(_CONTROL.findall(item))
                    item = _CONTROL.sub("", item)
                if _BEARER.search(item) or _KEY_LIKE.search(item):
                    counters["redactions"] += 1
                    return _BEARER.sub("[REDACTED]", _KEY_LIKE.sub("[REDACTED]", item))
                if _PRIVATE_PATH.search(item):
                    counters["redactions"] += 1
                    return "[REDACTED]"
                if _INJECTION.search(item):
                    counters["injection"] = True
                if len(item) > 4000:
                    counters["truncated"].append(path)
                    return item[:4000]
                return item
            return item

        sanitized = clean(value, "")
        return SanitizationResult(
            value=sanitized,
            redaction_count=int(counters["redactions"]),
            reasoning_content_present=bool(counters["reasoning"]),
            control_character_count=int(counters["controls"]),
            rejected_fields=tuple(counters["rejected"]),
            truncated_fields=tuple(counters["truncated"]),
            injection_pattern_detected=bool(counters["injection"]),
        )


def sanitize_details(value: Any) -> tuple[Any, dict[str, Any]]:
    result = AuditSanitizer().sanitize(value)
    metadata = {
        "sanitization_result": "REDACTED" if result.redaction_count else "CLEAN",
        "redaction_count": result.redaction_count,
        "reasoning_content_present": result.reasoning_content_present,
        "rejected_fields": list(result.rejected_fields),
        "truncated_fields": list(result.truncated_fields),
        "control_character_count": result.control_character_count,
        "injection_pattern_detected": result.injection_pattern_detected,
    }
    return result.value, metadata


def build_input_manifest(
    *,
    role: str,
    snapshot_id: str,
    state_version: int,
    messages: Iterable[Mapping[str, Any]],
    actual_fields: Iterable[str],
) -> dict[str, Any]:
    """Describe model input without retaining messages or natural language."""

    message_list = list(messages)
    encoded = canonical_json(message_list)
    sanitization = AuditSanitizer().sanitize(message_list)
    history_count = max(0, len(message_list) - 2)
    natural_language_count = sum(
        1
        for message in message_list
        if str(message.get("role", "")) not in {"system", "user"}
    )
    reasoning_count = sum(
        1
        for message in message_list
        if "reasoning_content" in canonical_json(message).lower()
    )
    manifest = {
        "role": role,
        "allowed_input_fields": sorted(set(actual_fields)),
        "actual_input_fields": sorted(set(actual_fields)),
        "snapshot_id": snapshot_id,
        "state_version": state_version,
        "correlation_id": None,
        "history_messages_count": history_count,
        "prior_round_natural_language_count": natural_language_count,
        "reasoning_content_count": reasoning_count,
        "input_bytes": len(encoded.encode("utf-8")),
        "sanitization_result": (
            "REDACTED" if sanitization.redaction_count else "CLEAN"
        ),
        "injection_pattern_detected": sanitization.injection_pattern_detected,
        "control_character_count": sanitization.control_character_count,
    }
    manifest["input_manifest_hash"] = canonical_sha256(manifest)
    return manifest

