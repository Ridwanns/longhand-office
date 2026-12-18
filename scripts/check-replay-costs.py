"""Trade-cost sensitivity after check-advanced-replay.py. No price imputation."""
import argparse
import csv
import json
import math
from collections import defaultdict
from itertools import groupby
from pathlib import Path


def evaluate(directory, data, cost_bp):
    if not math.isfinite(cost_bp) or not 0 <= cost_bp < 10000:
        raise ValueError('Invalid cost per side')
    cost = cost_bp / 10000
    manifest = json.loads((data / 'manifest.json').read_text(encoding='utf8'))
    entries = {(e['market'], e['ticker']): e for e in manifest['histories']}
    with (directory / 'coverage.csv').open(newline='', encoding='utf8') as stream:
        coverage = {(r['market'], r['ticker'], int(r['horizon'])): r for r in csv.DictReader(stream)}
    groups = defaultdict(list)
    skipped = defaultdict(int)
    with (directory / 'predictions.csv').open(newline='', encoding='utf8') as stream:
        for key, series in groupby(csv.DictReader(stream), lambda r: (r['market'], r['ticker'])):
            entry = entries[key]
            source = json.loads((data / entry['file']).read_text(encoding='utf8'))
            meta = source['metadata']
            if (meta['market'], meta['ticker']) != key or meta['retrievedAt'] != entry['retrievedAt']:
                raise ValueError('Snapshot mismatch')
            history = [b for b in source['rows'] if b['complete'] and b['date'] <= entry['modelCutoff']]
            index = {bar['date']: i for i, bar in enumerate(history)}
            for row in series:
                if row['type'] != 'EQUITY' or row['pilot'] != '0' or row['origin'] < '2026-07-01':
                    continue
                group = key[0], int(row['horizon'])
                if meta['sourceHash'] != coverage[(*key, group[1])]['source_hash']:
                    raise ValueError('Replay source changed')
                i, j = index[row['origin']], index[row['target']]
                if j - i != group[1] or row['last_training_target'] > row['origin']:
                    raise ValueError('Non-causal window')
                # Compare independent trades on identical dates. Use actual prints
                # at the next open and the target close, never the signal close.
                opening, closing = history[i + 1], history[j]
                lot = 100 if key[0] == 'IDX' else 1
                if not all(all(isinstance(bar.get(k), (int, float)) and math.isfinite(bar[k])
                               and bar[k] > 0 for k in ('open','high','low','rawClose','volume'))
                           and bar['volume'] >= lot and bar['low'] <= min(bar['open'], bar['rawClose'])
                           and bar['high'] >= max(bar['open'], bar['rawClose']) for bar in (opening, closing)):
                    skipped[group] += 1
                    continue
                ratio = closing['rawClose'] / opening['open']
                net = ratio * (1 - cost) / (1 + cost) - 1
                signal = float(row['DampedAR'])
                if not math.isfinite(signal):
                    raise ValueError('Invalid signal')
                groups[group].append((key[1], signal > 0, net))
    result = []
    for (market, horizon), rows in sorted(groups.items()):
        n = len(rows)
        result.append(dict(market=market, sessions=horizon, per_side_bp=cost_bp,
            instruments=len({r[0] for r in rows}), windows=n, omitted=skipped[market,horizon],
            trades=sum(long for _,long,_ in rows),
            long_cash_pct=100*math.fsum(ret for _,long,ret in rows if long)/n,
            always_long_pct=100*math.fsum(ret for _,_,ret in rows)/n))
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    parser.add_argument('--data', type=Path, default=Path('.pages-data'))
    parser.add_argument('--cost-bp', type=float, required=True, help='Hypothetical all-in cost per side')
    args = parser.parse_args()
    print(json.dumps(evaluate(args.directory, args.data, args.cost_bp), indent=2))
