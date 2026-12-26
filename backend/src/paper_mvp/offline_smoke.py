"""Original fixed synthetic market snapshot only; no market transport."""
from __future__ import annotations
from decimal import Decimal
from paper_mvp.models import Candle, IndicatorSummary, MarketBundle, SymbolFilters, SymbolMarketData

FIXED_TIME_MS = 1_735_776_000_000


def fixed_bundle() -> MarketBundle:
    filters = SymbolFilters(
        tick_size=Decimal("0.10"),
        lot_step_size=Decimal("0.001"),
        market_lot_step_size=Decimal("0.001"),
        min_notional=Decimal("5"),
        percent_price_multiplier_up=Decimal("1.0500"),
        percent_price_multiplier_down=Decimal("0.9500"),
    )

    def symbol_data(
        symbol: str,
        open_price: str,
        close_price: str,
        high_price: str,
        low_price: str,
        funding: str,
    ) -> SymbolMarketData:
        four_hour = Candle(
            open_time_ms=FIXED_TIME_MS - 4 * 60 * 60 * 1000,
            close_time_ms=FIXED_TIME_MS - 1,
            open=Decimal(open_price),
            high=Decimal(high_price),
            low=Decimal(low_price),
            close=Decimal(close_price),
            volume=Decimal("123.450"),
        )
        daily = Candle(
            open_time_ms=FIXED_TIME_MS - 24 * 60 * 60 * 1000,
            close_time_ms=FIXED_TIME_MS - 1,
            open=Decimal(open_price),
            high=Decimal(high_price),
            low=Decimal(low_price),
            close=Decimal(close_price),
            volume=Decimal("123.450"),
        )
        change = (Decimal(close_price) - Decimal(open_price)) / Decimal(open_price)
        return SymbolMarketData(
            symbol=symbol,  # type: ignore[arg-type]
            exchange_status="TRADING",
            tradeable=True,
            contract_price=Decimal(close_price),
            mark_price=Decimal(close_price),
            best_bid=Decimal(close_price) - Decimal("0.10"),
            best_ask=Decimal(close_price) + Decimal("0.10"),
            funding_rate=Decimal(funding),
            next_funding_time_ms=FIXED_TIME_MS + 8 * 60 * 60 * 1000,
            last_closed_4h=four_hour,
            last_closed_1d=daily,
            indicators=IndicatorSummary(
                change_4h=change * Decimal("100"),
                change_1d=change * Decimal("100"),
            ),
            filters=filters,
        )

    return MarketBundle(
        server_time_ms=FIXED_TIME_MS,
        collected_at_ms=FIXED_TIME_MS,
        symbols=(
            symbol_data("BTCUSDT", "94000", "95000", "96000", "93000", "0.0001"),
            symbol_data("ETHUSDT", "3400", "3500", "3550", "3350", "-0.00005"),
        ),
        freshness={
            "server_time": FIXED_TIME_MS,
            "exchange_info": FIXED_TIME_MS,
            "kline_4h": FIXED_TIME_MS,
            "kline_1d": FIXED_TIME_MS,
            "contract_price": FIXED_TIME_MS,
            "book_ticker": FIXED_TIME_MS,
            "mark_price": FIXED_TIME_MS,
            "funding": FIXED_TIME_MS,
        },
    )

