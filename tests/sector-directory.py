"""Offline checks for the dated sector directory. No Yahoo calls or file writes."""
from pathlib import Path
import runpy
import sys
import unittest
from unittest.mock import Mock, patch

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/refresh-sector-directory.py"


class SectorDirectoryTests(unittest.TestCase):
    def collect(self, pages):
        provider = Mock()
        provider.EquityQuery.return_value.valid_values = {"sector": ["Energy"]}
        provider.screen.side_effect = pages
        with patch.dict(sys.modules, yfinance=provider), patch("time.sleep"):
            collect = runpy.run_path(str(SCRIPT))["collect"]
            result = collect("IDX", ["JKT"], None)
        return result, [call.kwargs["offset"] for call in provider.screen.call_args_list]

    def test_listing_filters_and_pagination(self):
        rows = [{"currency": "IDR", "exchange": "JKT", "quoteType": "EQUITY",
                 "symbol": f"AA{chr(65+i//26)}{chr(65+i%26)}.JK", "longName": str(i)}
                for i in range(600)]
        for override in [{"currency": "USD"}, {"quoteType": "ETF"}, {"exchange": "NMS"}, {"symbol": "QQQQ"}]:
            rows.append({**rows[0], "symbol": "QQQQ.JK", **override})
        directory, offsets = self.collect([{"total": len(rows), "quotes": rows[j:j+250]}
                                           for j in range(0, len(rows), 250)])
        self.assertEqual(offsets, [0, 250, 500])
        self.assertEqual(len(directory), 600)
        self.assertEqual(directory["AAAA.JK"], ["Energy", "0"])

    def test_incomplete_or_conflicting_membership_aborts_collection(self):
        row = {"currency": "IDR", "exchange": "JKT", "quoteType": "EQUITY",
               "symbol": "AAAA.JK", "longName": "Issuer"}
        with self.assertRaisesRegex(ValueError, "Invalid sector page"):
            self.collect([{"total": 2, "quotes": [row]}, {"total": 2, "quotes": []}])
        with self.assertRaisesRegex(ValueError, "Conflicting assignment"):
            self.collect([{"total": 2, "quotes": [row, {**row, "longName": "Different issuer"}]}])


if __name__ == "__main__":
    unittest.main()
