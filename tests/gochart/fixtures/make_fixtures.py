"""
Reference outputs of niveshmarg-edge's Python study engines on the candle files in this folder,
for the TypeScript ports' parity tests (tests/gochart/parity.test.ts).

Run from a niveshmarg-edge checkout, with its virtualenv:

    cd ../niveshmarg-edge && PYTHONPATH=. .venv/bin/python ../niveshmarg-home/tests/gochart/fixtures/make_fixtures.py

Settings match how niveshmarg-home calls its ports: every instrument continuous (UTC grid), cost
0.07% a side (Binance taker) and a 0.2R cost cap; SMC on 1500 bars drawing the last 150; chart
patterns on the last 500 bars.
"""
import contextlib
import json
import math
import os
import sys
from datetime import datetime, timezone

import numpy as np
import pandas as pd

with contextlib.redirect_stdout(sys.stderr):
    from apps.quant.chart_patterns import build_pattern_overlay_payload
    from apps.quant.levels import CRYPTO_SESSIONS, level_rows, prior_period_levels
    from apps.quant.smc import build_smc_overlay_payload

HERE = os.path.dirname(os.path.abspath(__file__))
COST = {"cost_pct": 0.07, "max_cost_r": 0.2}
SETS = [("BTCUSDT", "15m"), ("ETHUSDT", "1h"), ("SOLUSDT", "5m"), ("BTCUSDT", "1d"), ("ETHUSDT", "4h"), ("BTCUSDT", "1m")]


def frame(sym, tf):
    with open(os.path.join(HERE, f"candles_{sym}_{tf}.json")) as fh:
        return pd.DataFrame(json.load(fh))


def clean(value):
    if isinstance(value, dict):
        return {str(k): clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    if isinstance(value, (np.bool_,)):
        return bool(value)
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        return None if not math.isfinite(float(value)) else float(value)
    return value


out = {"smc": {}, "patterns": {}, "levels": {}}
for sym, tf in SETS:
    df = frame(sym, tf)
    cid = f"BINANCE:{sym}"
    key = f"{sym}_{tf}"
    out["smc"][key] = build_smc_overlay_payload(df, canonical_id=cid, timeframe=tf, continuous=True,
                                                last_bar_closed=True, display_bars=150, **COST)
    out["patterns"][key] = build_pattern_overlay_payload(df.tail(500).reset_index(drop=True), None, canonical_id=cid,
                                                         timeframe=tf, **COST)

# A forming last bar: used only as the current price
df = frame("BTCUSDT", "15m")
out["smc"]["BTCUSDT_15m_forming"] = build_smc_overlay_payload(df, canonical_id="BINANCE:BTCUSDT", timeframe="15m",
                                                               continuous=True, last_bar_closed=False, display_bars=150, **COST)
# Intrabar resolution of bars that touch both the stop and the target, from 1m bars
out["patterns"]["BTCUSDT_15m_intrabar"] = build_pattern_overlay_payload(
    df.tail(500).reset_index(drop=True), None, canonical_id="BINANCE:BTCUSDT", timeframe="15m",
    intrabar_df=frame("BTCUSDT", "1m"), **COST)

# Key levels at a few moments, from daily and 15m bars (UTC, Asia / London / New York)
daily, intraday = frame("BTCUSDT", "1d"), frame("BTCUSDT", "15m")
for label, now in (("end", 1796947200), ("midweek", 1796947200 - 2 * 86400 - 5 * 3600), ("early", 1796947200 - 9 * 86400 + 600)):
    result = prior_period_levels(daily, intraday, datetime.fromtimestamp(now, tz=timezone.utc), "UTC", CRYPTO_SESSIONS)
    out["levels"][label] = {"now": now, "levels": level_rows(result), "periods": result["periods"], "missing": result["missing"]}

with open(os.path.join(HERE, "edge_reference.json"), "w") as fh:
    json.dump(clean(out), fh, separators=(",", ":"))
print("wrote edge_reference.json")
