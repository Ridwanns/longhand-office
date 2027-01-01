"""Refresh the dated Yahoo sector membership snapshot used by the offline scan.

Run from the repository root with the same environment as yahoo-stock-directory.py.
Uses public listing data only. A failed request leaves the last snapshot intact.
"""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import time

import yfinance as yf


def collect(market, exchanges, universe):
    directory = {}
    select = yf.EquityQuery("is-in" if len(exchanges) > 1 else "eq", ["exchange", *exchanges])
    sectors = sorted(select.valid_values["sector"])
    for sector in sectors:
        query = yf.EquityQuery("and", [select, yf.EquityQuery("eq", ["sector", sector])])
        offset = 0
        expected = None
        while expected is None or offset < expected:
            response = yf.screen(query, offset=offset, size=250, sortField="ticker", sortAsc=True)
            rows = response["quotes"]
            if expected is None:
                expected = response["total"]
            if not isinstance(expected, int) or not 0 < expected <= 20000 or not rows:
                raise ValueError(f"Invalid sector page for {market} {sector} at {offset}")
            for row in rows:
                symbol = row["symbol"]
                if market == "IDX":
                    if not re.fullmatch(r"[A-Z]{4}\.JK", symbol) or row.get("currency") != "IDR":
                        continue
                elif symbol.replace(".", "-") not in universe or row.get("currency") != "USD":
                    continue
                if row.get("exchange") not in exchanges or row.get("quoteType") != "EQUITY":
                    continue
                name = row.get("longName") or row.get("shortName")
                if not name:
                    continue
                if symbol in directory and directory[symbol] != [sector, name]:
                    raise ValueError(f"Conflicting assignment for {symbol}")
                directory[symbol] = [sector, name]
            offset += len(rows)
            time.sleep(.35)
        print(market, sector, offset, len(directory), flush=True)
    if len(directory) < (4000 if market == "US" else 600):
        raise ValueError(f"Unexpectedly low sector coverage for {market}")
    return directory


if __name__ == "__main__":
    yf.set_tz_cache_location(str(Path(".tools/yfinance-sector-cache").resolve()))
    root = Path("sources")
    universe = set((root / "intelligence-us.txt").read_text(encoding="utf8").splitlines())
    us = collect("US", ["NMS", "NYQ", "ASE", "NGM", "NCM", "PCX", "BTS"], universe)
    idx = collect("IDX", ["JKT"], None)
    metadata = {"source": "Yahoo Finance equity screener", "provider": "yfinance " + yf.__version__,
                "asOf": datetime.now(timezone.utc).date().isoformat()}
    parts = [json.dumps(metadata)[:-1]]
    for market, records in [("US", us), ("IDX", idx)]:
        body = ",\n".join(json.dumps(key) + ":" + json.dumps(records[key], ensure_ascii=False)
                          for key in sorted(records))
        parts.append(json.dumps(market) + ":{\n" + body + "\n}")
    path = root / "market-sectors.json"
    stage = path.with_suffix(".tmp")
    stage.write_text(",\n".join(parts) + "}\n", encoding="utf8")
    stage.replace(path)
