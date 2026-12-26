"""Offline demo excerpt: original deterministic fake provider only."""
from __future__ import annotations
from collections import defaultdict
from typing import Any, Iterable
from paper_mvp.provider_config import PROVIDER_NEUTRAL_CONFIG_VERSION, role_config
from paper_mvp.provider_neutral import AgentRequest, ProviderError, ProviderRequestMetadata, StructuredAgentResult, arguments_hash, utc_now_iso

class FakeProviderAdapter:
    """Deterministic neutral provider used by all local tests."""

    provider_name = "fake"

    def __init__(
        self,
        responses: dict[str, Iterable[StructuredAgentResult | ProviderError]],
        *,
        model_name: str = "fake-model",
    ) -> None:
        self.model_name = model_name
        self._responses = {role.upper(): list(values) for role, values in responses.items()}
        self.calls: list[AgentRequest] = []
        self.call_counts: defaultdict[str, int] = defaultdict(int)

    def status(self) -> dict[str, Any]:
        return {
            "provider": self.provider_name,
            "model": self.model_name,
            "status": "READY",
            "configured": True,
            "schema_version": PROVIDER_NEUTRAL_CONFIG_VERSION,
        }

    async def complete(self, request: AgentRequest) -> StructuredAgentResult:
        self.calls.append(request)
        role = request.role.upper()
        self.call_counts[role] += 1
        values = self._responses.get(role, [])
        if not values:
            metadata = ProviderRequestMetadata(
                provider="fake",
                model=request.model,
                role=role_config(role).role,
                mode="FAKE",
                endpoint="local://fake",
                request_id=None,
                request_started_at=utc_now_iso(),
                request_finished_at=utc_now_iso(),
                latency_ms=0,
                finish_reason="stop",
                input_tokens=None,
                output_tokens=None,
                reasoning_tokens=None,
                cache_hit_tokens=None,
                retry_index=request.retry_index,
                request_status="FAKE_RESPONSE_MISSING",
                transport_status="NOT_ATTEMPTED",
                schema_version=PROVIDER_NEUTRAL_CONFIG_VERSION,
            )
            raise ProviderError("FAKE_RESPONSE_MISSING", metadata)
        value = values.pop(0)
        if isinstance(value, ProviderError):
            raise value
        return value


def metadata_for_fake(
    *,
    role: str,
    model: str,
    tool_name: str,
    arguments: dict[str, Any],
    retry_index: int = 0,
) -> ProviderRequestMetadata:
    now = utc_now_iso()
    return ProviderRequestMetadata(
        provider="fake",
        model=model,
        role=role_config(role).role,
        mode="FAKE",
        endpoint="local://fake",
        request_id=None,
        request_started_at=now,
        request_finished_at=now,
        latency_ms=0,
        finish_reason="stop",
        input_tokens=None,
        output_tokens=None,
        reasoning_tokens=None,
        cache_hit_tokens=None,
        retry_index=retry_index,
        request_status="COMPLETED",
        transport_status="COMPLETED",
        schema_version=PROVIDER_NEUTRAL_CONFIG_VERSION,
        tool_name=tool_name,
        arguments_hash=arguments_hash(arguments),
    )

