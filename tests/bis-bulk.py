"""Offline checks for the official BIS CSV archive reader."""
import csv
import hashlib
import io
import sys
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import bis_bulk as bis


def archive(rows, flow='WS_CBPOL', extra=False, duplicate=False):
    data = io.BytesIO()
    text = io.StringIO()
    columns = 'STRUCTURE STRUCTURE_ID ACTION FREQ REF_AREA UNIT_MEASURE UNIT_MULT OBS_CONF OBS_STATUS TIME_PERIOD OBS_VALUE TITLE'.split()
    writer = csv.writer(text)
    writer.writerow(columns + (['FREQ: Frequency'] if duplicate else []))
    for row in rows:
        record = dict(zip(columns, ['dataflow', f'BIS:{flow}(1.0): Series', 'I', 'D: Daily', 'ID: Indonesia',
                                    '368: Rate', '0: Units', 'F: Free', 'A: Actual', '2026-10-22', '0', 'Rate, ID\nPolicy']))
        record.update(row)
        writer.writerow(record.values())
    with zipfile.ZipFile(data, mode='w', compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr(flow + '_csv_flat.csv', text.getvalue().encode('utf-8-sig'))
        if extra:
            z.writestr('unexpected.csv', '')
    return data.getvalue()


class BulkTest(unittest.TestCase):
    def read(self, data, flow='WS_CBPOL'):
        return bis.collect(data, flow, {'D': ['ID'], 'M': ['ID']}, '2025-01-01')

    def test_preserves_notes_flags_and_origin(self):
        data = archive([{}, {'TIME_PERIOD': '2026-10-23', 'OBS_VALUE': 'NaN', 'OBS_STATUS': 'M: Missing'}])
        result = self.read(data)
        self.assertEqual(result['sourceHash'], hashlib.sha256(data).hexdigest())
        self.assertEqual(result['series']['D.ID'], {
            'rows': [['2026-10-22', '0', 'A', '0', 'F'], ['2026-10-23', 'NaN', 'M', '0', 'F']],
            'notes': 'Rate, ID\nPolicy'})

    def test_filters_periods_frequency_and_area(self):
        data = archive([{'TIME_PERIOD': '2024-12-31'}, {'REF_AREA': 'US'}, {'FREQ': 'Q'},
                        {'FREQ': 'M', 'TIME_PERIOD': '1999-12'}, {'FREQ': 'M', 'TIME_PERIOD': '2000-01'}])
        self.assertEqual(self.read(data)['series']['M.ID']['rows'], [['2000-01', '0', 'A', '0', 'F']])
        self.assertNotIn('D.ID', self.read(data)['series'])

    def test_cpi_uses_published_rate_only(self):
        data = archive([dict(UNIT_MEASURE=unit, FREQ='M', TIME_PERIOD='2026-09', OBS_VALUE=value)
                        for unit, value in [('628', '145.2'), ('771', '2.5')]], 'WS_LONG_CPI')
        self.assertEqual(self.read(data, 'WS_LONG_CPI')['series']['M.ID']['rows'], [['2026-09', '2.5', 'A', '0', 'F']])

    def test_rejects_archive_and_schema_changes(self):
        for data in [archive([{}], extra=True), archive([{}], duplicate=True), archive([{}], 'OTHER'),
                     archive([{'STRUCTURE_ID': 'OTHER:WS_CBPOL(1.0)'}]), archive([{'ACTION': 'D'}]),
                     archive([{'TIME_PERIOD': '2026-10'}]), archive([{'EXTRA': 'x'}])]:
            with self.assertRaises(ValueError):
                self.read(data)

    def test_limits_and_fixed_origin(self):
        for limit in ('MAX_DOWNLOAD', 'MAX_CSV'):
            with patch.object(bis, limit, 1), self.assertRaises(ValueError):
                self.read(archive([{}]))
        with self.assertRaises(ValueError):
            bis.download('OTHER')
        with self.assertRaises(ValueError):
            bis.FixedOrigin().redirect_request(None, None, 302, '', {}, 'https://example.org/')


if __name__ == '__main__':
    unittest.main()
