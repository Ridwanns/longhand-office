"""Read-only reconciliation using Python csv/JSON, independent of Node projections."""
import csv
import io
import json
import hashlib
import subprocess
import urllib.request
import concurrent.futures
import calendar
import datetime
import argparse
from pathlib import Path
from macro_retention import retained_match
from bis_bulk import download as download_bulk, read_rows as bulk_rows

registry = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e',
    "import {EXTENDED_SERIES} from './macro-extended-contract.js';process.stdout.write(JSON.stringify(EXTENDED_SERIES))"
]).decode('utf8'))
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--snapshot', default='.pages-data/macro-extended.json', help='Local public snapshot to reconcile')
parser.add_argument('--baseline', default='.tools/source-baseline/macro-extended.json', help='Prior successful full Pages artifact JSON; only for exact retained-series checks')
args = parser.parse_args()
feed = json.loads(Path(args.snapshot).read_text(encoding='utf8'))
review = json.loads(Path('sources/macro-extended-reviewed.json').read_text(encoding='utf8'))
sources = {}
baseline = json.loads(Path(args.baseline).read_text(encoding='utf8')) if any(s.get('refreshError') for s in feed['series']) else None
active = [s for s in feed['series'] if not s.get('refreshError') and registry[s['id']]['provider'] != 'reviewed']
urls = sorted({registry[s['id']]['url'] for s in active if 'sourceArchive' not in s})

def acquire(url):
    accept = 'application/vnd.sdmx.data+csv;version=1.0.0' if 'stats.bis.org' in url else 'application/json,text/csv'
    request = urllib.request.Request(url, headers={'Accept': accept})
    with urllib.request.urlopen(request, timeout=35) as response:
        data = response.read(15000001)
    if len(data) > 15000000:
        raise ValueError('Source exceeds audit limit')
    text = data.decode('utf8')
    parsed = json.loads(text) if 'ec.europa.eu' in url else list(csv.DictReader(io.StringIO(text, newline='')))
    return url, (hashlib.sha256(text.encode()).hexdigest(), parsed)

def bounded_acquire(url):
    try:
        return acquire(url)
    except Exception as exc:
        return url, {'error': str(exc)[:240]}

with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
    for url, source in executor.map(bounded_acquire, urls):
        sources[url] = source

# Re-download the archive independently. The daily and monthly policy series
# refer to the same ZIP, so acquire it once and reconcile every selected row.
for flow in sorted({s['sourceArchive'] for s in active if 'sourceArchive' in s}):
    specs = [registry[s['id']] for s in active if s.get('sourceArchive') == flow]
    areas = {}
    for spec in specs:
        if {'bisPolicy': 'WS_CBPOL', 'bisCpi': 'WS_LONG_CPI'}.get(spec['provider']) != flow:
            raise ValueError('Unexpected archive for this macro series')
        areas.setdefault(spec['frequency'], set()).add(spec['area'])
    try:
        data = download_bulk(flow)
        digest = hashlib.sha256(data).hexdigest()
        start = str(int(feed['generatedAt'][:4]) - 1) + '-01-01'
        by_series = {}
        for row in bulk_rows(data, flow, areas, start):
            key = (row['FREQ'], row['REF_AREA'])
            by_series.setdefault(key, []).append({k: row[k] for k in (
                'FREQ', 'REF_AREA', 'UNIT_MEASURE', 'UNIT_MULT', 'OBS_CONF',
                'TIME_PERIOD', 'OBS_VALUE', 'OBS_STATUS')})
        for spec in specs:
            sources[(flow, spec['frequency'], spec['area'])] = (
                digest, by_series.get((spec['frequency'], spec['area']), []))
    except Exception as exc:
        for spec in specs:
            sources[(flow, spec['frequency'], spec['area'])] = {'error': str(exc)[:240]}

def number(value):
    return None if value is None or str(value) in ['', '.', 'NaN'] else float(value)

checks, retained, failures = [], [], []
for item in feed['series']:
    spec = registry[item['id']]
    try:
        if item.get('refreshError'):
            assert baseline['format'] == feed['format'] and baseline['version'] == feed['version'], 'Incompatible verified baseline'
            retained_match(item, baseline, feed['generatedAt'])
            retained.append({'id': item['id'], 'retrievedAt': item['retrievedAt'], 'refreshAttemptAt': item['refreshAttemptAt'], 'reason': item['refreshError'], 'status': 'exact-prior-verified-copy; no fresh source confirmation'})
            continue
        expected = []
        if spec['provider'] == 'reviewed':
            entry = next(r for r in review['series'] if r['id'] == item['id'])
            assert item['retrievedAt'] == entry.get('reviewedAt', review['reviewedAt'])
            expected = [(o['date'], o['value']) for o in entry['observations']]
            assert item['sourceHash'] == hashlib.sha256(Path('sources/macro-extended-reviewed.json').read_bytes()).hexdigest()
        else:
            source = sources[(item['sourceArchive'], spec['frequency'], spec['area'])] if 'sourceArchive' in item else sources[spec['url']]
            assert not isinstance(source, dict), source.get('error')
            digest, raw = source
            assert item['sourceHash'] == digest, 'Acquired source response changed; recollect before reconciliation'
            if spec['provider'].startswith('bis'):
                expected = [(r['TIME_PERIOD'] + ('-01' if spec['frequency'] == 'M' else ''), number(r['OBS_VALUE']))
                            for r in raw if r['REF_AREA'] == spec['area'] and r['FREQ'] == spec['frequency']]
                selected = [r for r in raw if r['REF_AREA'] == spec['area'] and r['FREQ'] == spec['frequency']]
                assert all(r['UNIT_MEASURE'] == ('771' if spec['metric'] == 'inflation' else '368')
                           and r['UNIT_MULT'] == '0' and r['OBS_CONF'] == 'F' for r in selected)
                if 'sourceArchive' in item:
                    flags = {r['TIME_PERIOD'] + ('-01' if spec['frequency'] == 'M' else ''): r['OBS_STATUS'] for r in selected}
                    assert len(flags) == len(selected), 'Duplicate archive period'
                    assert all(flags[o['date']] == o['sourceFlag'] for o in item['observations']), 'Source status differs'
            elif spec['provider'].startswith('euro'):
                dimensions = raw['id']
                area = raw['dimension']['geo']['category']['index'][spec['area']]
                for month, offset in raw['dimension']['time']['category']['index'].items():
                    positions = {'freq': 0, 'int_rt': 0, 'maturity': 0, 'geo': area, 'time': offset}
                    flat, stride = 0, 1
                    for dim, size in reversed(list(zip(dimensions, raw['size']))):
                        flat += positions[dim] * stride
                        stride *= size
                    expected.append((month + '-01', number(raw.get('value', {}).get(str(flat)))))
            else:
                assert raw and list(raw[0]) == ['observation_date', spec['code']]
                expected = [(r['observation_date'], number(r[spec['code']])) for r in raw]
        cutoff = item['retrievedAt'][:10]
        def completed(date):
            if spec['frequency'] == 'D':
                return date <= cutoff
            year, month = int(date[:4]), int(date[5:7])
            if spec['frequency'] == 'Q':
                month += 2
            return datetime.date(year, month, calendar.monthrange(year, month)[1]).isoformat() <= cutoff
        expected = sorted((d, v) for d, v in expected if d >= '2000-01-01' and completed(d))
        assert not item.get('error'), item.get('error')
        assert len(expected) == len(item['observations']), 'Observation count differs'
        for (date, value), actual in zip(expected, item['observations']):
            assert date == actual['date'], 'Period differs'
            assert (value is None and actual['value'] is None) or (
                value is not None and actual['value'] is not None
                and abs(value - actual['value']) <= 1e-10 * max(1, abs(value))), date
        checks.append({'id': item['id'], 'observations': len(expected)})
    except Exception as exc:
        failures.append({'id': item['id'], 'error': str(exc)})

report = {'snapshot': feed['generatedAt'], 'series': len(checks),
          'observations': sum(c['observations'] for c in checks), 'checks': checks, 'retained': retained, 'failures': failures}
Path('validation').mkdir(exist_ok=True)
Path('validation/macro-extended-source-audit.json').write_text(json.dumps(report, indent=2), encoding='utf8')
print(json.dumps({k: v for k, v in report.items() if k != 'checks'}))
raise SystemExit(bool(failures))
