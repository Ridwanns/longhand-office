"""Offline comparison tests. No Flowless installation or user data required."""
import json
import runpy
import unittest
from pathlib import Path
from unittest.mock import patch

check = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts/verify-flowless.py'))['check_office']
row = dict(date='2026-10-09', close=100, volume=50)
quote = dict(provider='flowless', market='IDX', priceKind='daily-close', currency='IDR',
             symbol='BBCA', date=row['date'], price=row['close'], volume=row['volume'], realtime=False)


class CompareOffice(unittest.TestCase):
    def compare(self, body, status=200):
        with patch('http.client.HTTPConnection') as http:
            client = http.return_value
            response = client.getresponse.return_value
            response.status = status
            response.read.return_value = json.dumps(body).encode()
            response.getheader.return_value = 'application/json'
            try:
                check(4174, 'BBCA', '2026-10-11', row)
            finally:
                http.assert_called_once_with('127.0.0.1', 4174, timeout=20)
                client.request.assert_called_once_with('GET', '/api/market/flowless/price?symbol=BBCA.JK&asOf=2026-10-11')
                client.close.assert_called_once()

    def test_weekend_uses_recorded_close(self):
        self.compare(quote)

    def test_changed_data_or_origin_fails(self):
        for field, value in [('price', 110), ('date', '2026-10-12'), ('volume', 0), ('symbol', 'BBRI'),
                             ('currency', 'USD'), ('realtime', True), ('provider', 'other'), ('priceKind', 'adjusted')]:
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, 'differs'):
                self.compare({**quote, field: value})

    def test_redirects_and_errors_are_not_followed_or_counted(self):
        for status in (302, 404, 502):
            with self.assertRaisesRegex(ValueError, f'HTTP {status}'):
                self.compare({'error': 'TEST ONLY'}, status)
        with self.assertRaisesRegex(ValueError, 'large'):
            self.compare('x' * 100001)

    def test_no_reference_never_counts_as_a_match(self):
        with self.assertRaisesRegex(ValueError, 'No reference'):
            check(4174, 'BBCA', '2026-10-11', None)


if __name__ == '__main__':
    unittest.main()
