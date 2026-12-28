"""Read the official BIS flat files without extracting them to disk."""
import csv
import hashlib
import io
import json
import re
import sys
import urllib.request
import zipfile

FLOWS = {'WS_CBPOL': '368', 'WS_LONG_CPI': '771'}
MAX_DOWNLOAD = 12_000_000
MAX_CSV = 600_000_000


class FixedOrigin(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Unexpected BIS download redirect")


def download(flow):
    if flow not in FLOWS:
        raise ValueError('Unsupported BIS dataset')
    url = f'https://data.bis.org/static/bulk/{flow}_csv_flat.zip'
    request = urllib.request.Request(url, headers={'User-Agent': 'LonghandOffice-public-macro-coverage/1.0'})
    with urllib.request.build_opener(FixedOrigin).open(request, timeout=45) as response:
        if response.status != 200:
            raise ValueError('Incomplete BIS download')
        return response.read(MAX_DOWNLOAD + 1)


def read_rows(data, flow, areas, daily_start):
    if flow not in FLOWS or not 0 < len(data) <= MAX_DOWNLOAD:
        raise ValueError('Invalid BIS archive or size')
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if archive.namelist() != [flow + '_csv_flat.csv']:
            raise ValueError('Unexpected BIS archive member')
        info = archive.infolist()[0]
        if not 0 < info.file_size <= MAX_CSV:
            raise ValueError('Unexpected BIS expanded size')
        with archive.open(info) as stream, io.TextIOWrapper(stream, encoding='utf-8-sig', newline='') as text:
            rows = csv.reader(text, strict=True)
            names = [label.split(':', 1)[0] for label in next(rows)]
            required = {'STRUCTURE', 'STRUCTURE_ID', 'ACTION', 'FREQ', 'REF_AREA', 'UNIT_MEASURE',
                        'UNIT_MULT', 'OBS_CONF', 'OBS_STATUS', 'TIME_PERIOD', 'OBS_VALUE'}
            if not required.issubset(names) or len(set(names)) != len(names):
                raise ValueError('Invalid BIS columns')
            pos = {name: i for i, name in enumerate(names)}
            count = 0
            for row in rows:
                if len(row) != len(names):
                    raise ValueError('Malformed BIS record')
                freq = row[pos['FREQ']].partition(':')[0]
                if freq not in areas or row[pos['REF_AREA']].partition(':')[0] not in areas[freq]:
                    continue
                if (row[pos['STRUCTURE']] != 'dataflow' or row[pos['ACTION']] != 'I'
                        or row[pos['STRUCTURE_ID']].split(': ', 1)[0] != f'BIS:{flow}(1.0)'):
                    raise ValueError('Unexpected BIS dataflow')
                if row[pos['UNIT_MEASURE']].partition(':')[0] != FLOWS[flow]:
                    continue
                date = row[pos['TIME_PERIOD']]
                if not re.fullmatch(r'\d{4}-\d{2}-\d{2}' if freq == 'D' else r'\d{4}-\d{2}', date):
                    raise ValueError('Unexpected BIS period')
                if date < (daily_start if freq == 'D' else '2000-01'):
                    continue
                count += 1
                if count > 100_000:
                    raise ValueError('BIS selection exceeds limit')
                result = dict(zip(names, row))
                for name in ('REF_AREA', 'FREQ', 'UNIT_MEASURE', 'UNIT_MULT', 'OBS_CONF', 'OBS_STATUS'):
                    result[name] = result[name].partition(':')[0]
                result['DATAFLOW'] = f'BIS:{flow}(1.0)'
                yield result


def collect(data, flow, areas, daily_start):
    # Do not repeat potentially long method notes on every observation.
    series = {}
    fields = ('BREAKS', 'COVERAGE') if flow == 'WS_LONG_CPI' else (
        'TITLE', 'COMPILATION', 'SOURCE_REF', 'SUPP_INFO_BREAKS')
    for row in read_rows(data, flow, areas, daily_start):
        key = row['FREQ'] + '.' + row['REF_AREA']
        group = series.setdefault(key, {'rows': [], 'notes': {}})
        group['rows'].append([row[k] for k in ('TIME_PERIOD', 'OBS_VALUE', 'OBS_STATUS', 'UNIT_MULT', 'OBS_CONF')])
        for field in fields:
            if row.get(field):
                group['notes'][row[field]] = True
    for group in series.values():
        group['notes'] = ' | '.join(group['notes'])[:16000]
    return {'sourceHash': hashlib.sha256(data).hexdigest(), 'series': series}


if __name__ == '__main__':
    dataset, selected, start = sys.argv[1:]
    print(json.dumps(collect(download(dataset), dataset, json.loads(selected), start),
                     ensure_ascii=True, separators=(',', ':')))
