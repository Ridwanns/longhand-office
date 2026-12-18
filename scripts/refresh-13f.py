"""Build a public, reproducible two-quarter view of SEC 13F share positions.

Python 3.12 and duckdb. Only downloads data, never upstream scripts. The
pinned revision is the observation cutoff. See docs/office-managers.md.
"""
from collections import defaultdict
from hashlib import sha256
import json
import math
from pathlib import Path
import re
from urllib.request import Request, urlopen

import duckdb

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.tools' / '13f'
DATASET = 'ZipLime/institutional-portfolio-13f'
REVISION = '4ac423b49661fc7fec8938584f37f783faeac8c2'
PERIODS = ['2026-06-30', '2026-09-30']
MANAGERS = {
    "0002026053": "Pershing Square",
    "0001350694": "Bridgewater Associates",
    "0001067983": "Berkshire Hathaway",
    "0001167483": "Tiger Global",
    "0001135730": "Coatue",
    "0001040273": "Third Point",
    "0001536411": "Duquesne Family Office",
    "0001656456": "Appaloosa",
    "0001061768": "Baupost Group",
    "0001029160": "Soros Fund Management",
    "0001103804": "Viking Global",
    "0001747057": "D1 Capital",
    "0001061165": "Lone Pine Capital",
    "0001418814": "ValueAct",
    "0000909661": "Farallon Capital",
    "0001582090": "Sachem Head",
    "0000934639": "Maverick Capital",
    "0001112520": "Akre Capital",
    "0001037389": "Renaissance Technologies",
    "0001603466": "Point72",
    "0001423053": "Citadel Advisors",
    "0000923093": "Tudor Investment"
}


def download(url):
    req = Request(url, headers={'User-Agent': 'Longhand Office Research https://longhandresearch.github.io/'})
    with urlopen(req, timeout=120) as response:
        return response.read()


def partitions():
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / (REVISION + '.json')
    if not target.exists():
        target.write_bytes(download(f'https://huggingface.co/api/datasets/{DATASET}/revision/{REVISION}?blobs=true'))
    index = json.loads(target.read_bytes())
    if index['sha'] != REVISION:
        raise ValueError('Revision mismatch')
    files = {f['rfilename']: f for f in index['siblings']}

    def resolve(name):
        file = files[name]
        kind = name.split('/')[1]
        local = name.replace('/', '-') if 'part-' in name else name.split('/')[-1].replace('update-', kind+'-')
        path = CACHE / local
        expected = file['lfs']['sha256']
        if not path.exists() or sha256(path.read_bytes()).hexdigest() != expected:
            data = download(f'https://huggingface.co/datasets/{DATASET}/resolve/{REVISION}/{name}')
            if sha256(data).hexdigest() != expected:
                raise ValueError('Bad checksum ' + name)
            path.write_bytes(data)
        return str(path)

    years = {p[:4] for p in PERIODS} | {index['lastModified'][:4]}
    names = [n for n in files if n.endswith('.parquet') and
             any(n.startswith(f'data/filings/knowledge_year={y}/') for y in years)]
    return {resolve(n): n for n in names}, resolve, index['lastModified'][:10]


def rows(paths, columns):
    rel = duckdb.read_parquet(paths, union_by_name=True, filename=True, hive_partitioning=False)
    query = rel.filter(f"manager_cik in {tuple(MANAGERS)} and period_of_report in {tuple(PERIODS)}")
    result = query.project(columns)
    for row in result.fetchall():
        yield dict(zip(result.columns, row))


def whole(n):
    if not math.isfinite(n) or n != int(n) or not 0 <= n < 2**53:
        raise ValueError(f'Invalid amount {n}')
    return int(n)


def effective(reports):
    active = []
    for report in sorted(reports, key=lambda x: (x['accepted_at'], x['accession_number'])):
        form, amendment = report['form_type'], report['amendment_type']
        if form == '13F-HR' and not active:
            active = [report]
        elif form == '13F-HR/A' and active and amendment == 'RESTATEMENT':
            active = [report]
        elif form == '13F-HR/A' and active and amendment == 'NEW HOLDINGS':
            active.append(report)
        else:
            raise ValueError('Ambiguous 13F chain ' + report['accession_number'])
    if not active:
        raise ValueError('Missing manager quarter')
    return active


def compile_period(reports, holdings, ids):
    entries, links = {}, []
    for r in effective(reports):
        key = r['accession_number']
        data = holdings[key]
        if (not re.fullmatch(r'\d{10}-\d{2}-\d{6}', key)
                or r['parse_status'] != 'ok' or not r['control_totals_match'] or r['value_quality'] != 'ok'
                or len(data) != r['table_entry_total'] or len({x['row_index'] for x in data}) != len(data)
                or sum(whole(x['value_usd']) for x in data) != r['value_parsed']):
            raise ValueError('Unreconciled filing ' + key)
        scale = {'thousands': 1000, 'dollars': 1}[r['value_reported_units']]
        delta = whole(r['value_parsed']) - whole(r['table_value_total'])*scale
        if abs(delta) > (scale-1)*len(data):
            raise ValueError('Cover value mismatch ' + key)
        links.append(dict(accession=key, filed=str(r['filing_date']), type=r['amendment_type'] or r['form_type'],
                          lines=len(data), total=whole(r['value_parsed']), scale=scale, delta=delta))
        for x in sorted(data, key=lambda t: t['row_index']):
            if (x['manager_cik'] != r['manager_cik'] or x['period_of_report'] != r['period_of_report']
                    or x['value_flagged'] or not x['cusip']):
                raise ValueError('Review holding ' + key)
            if x['put_call'] or x['shares_or_principal_type'] != 'SH':
                continue
            # Keep different classes apart. Do not redistribute the CUSIP identifiers.
            code = x['cusip']
            symbol = x['ticker'] if x['match_confidence'] == 'high' and x['ticker'] else ''
            item = entries.setdefault(code, [ids.setdefault(code, len(ids)), x['issuer_name'],
                                             x['title_of_class'] or '', symbol, 0, 0])
            item[4] += whole(x['shares_or_principal'])
            item[5] += whole(x['value_usd'])
    positions = sorted(entries.values(), key=lambda x: (-x[5], x[0]))
    if not positions:
        raise ValueError('No public shares found')
    return dict(name=r['manager_name'], filings=links, limited=any(f['is_confidential_omitted'] for f in reports),
                positions=positions)


def main():
    files, resolve, as_of = partitions()
    reports, holdings = defaultdict(list), defaultdict(list)
    required = set()
    for filing in rows(list(files), '''filename, manager_cik, manager_name, period_of_report, filing_date,
        cast(accepted_at as varchar) as accepted_at, accession_number, form_type, amendment_type, parse_status,
        control_totals_match, value_quality, table_entry_total, value_parsed, value_reported_units,
        table_value_total, is_confidential_omitted'''):
        if filing['form_type'] not in ('13F-HR', '13F-HR/A'):
            continue
        reports[filing['manager_cik'], str(filing['period_of_report'])].append(filing)
        required.add(files[str(Path(filing['filename']))].replace('data/filings/', 'data/holdings/'))
    for h in rows([resolve(n) for n in sorted(required)], '''accession_number, manager_cik, period_of_report,
        issuer_name, title_of_class, ticker, cusip, match_confidence, row_index, put_call,
        shares_or_principal_type, shares_or_principal, value_usd, value_flagged'''):
        holdings[h['accession_number']].append(h)
    managers, ids = [], {}
    for cik, label in MANAGERS.items():
        periods = [compile_period(reports[cik, p], holdings, ids) for p in PERIODS]
        print(label, *[len(p['positions']) for p in periods])
        managers.append(dict(cik=cik, label=label, periods=periods))
    snapshot = dict(asOf=as_of, revision=REVISION, periods=PERIODS, managers=managers)
    license_dir = ROOT / 'docs' / 'ziplime'
    notice = '\n'.join((license_dir / name).read_text(encoding='utf8') for name in ['NOTICE', 'LICENSE'])
    header = '/* Longhand selection and aggregation from ZipLime. Generated by scripts/refresh-13f.py.\n'
    content = json.dumps(snapshot, ensure_ascii=True, separators=(',', ':')).replace('],[', '],\n[')
    dest = ROOT / 'office-13f.js'
    temp = dest.with_suffix('.js.tmp')
    temp.write_text(header+notice.rstrip()+'\n*/\nexport default '+content+';\n', encoding='utf8', newline='\n')
    temp.replace(dest)


if __name__ == '__main__':
    main()
