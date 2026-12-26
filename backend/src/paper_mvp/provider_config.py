"""Synthetic role metadata; never configures or calls a real model."""
from dataclasses import dataclass
from paper_mvp.provider_neutral import PROVIDER_NEUTRAL_SCHEMA_VERSION
PROVIDER_NEUTRAL_CONFIG_VERSION=PROVIDER_NEUTRAL_SCHEMA_VERSION
@dataclass(frozen=True, slots=True)
class RoleProviderConfig:
    role: str
    model: str
    provider: str = "fixture"
ROLE_PROVIDER_CONFIG={
    "A":RoleProviderConfig("market_analyst","fixture-A"),
    "B":RoleProviderConfig("risk_reviewer","fixture-B"),
    "C":RoleProviderConfig("final_adjudicator","fixture-C"),
}
def role_config(role):
    return ROLE_PROVIDER_CONFIG[role.upper()]
