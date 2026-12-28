"""Read-only independent check. Never invokes ingest, transform, or schema creation."""
import argparse
import http.client
import json
from datetime import date
from pathlib import Path
from urllib.parse import urlencode


def check_office(port, symbol, as_of, row):
    if not row:
        raise ValueError(f'No reference close for {symbol} on or before {as_of}')
    # Direct loopback only. No proxies or redirects for local portfolio lookups.
    client = http.client.HTTPConnection('127.0.0.1', port, timeout=20)
    try:
        query = urlencode({'symbol': symbol + '.JK', 'asOf': as_of})
        client.request('GET', '/api/market/flowless/price?' + query)
        response = client.getresponse()
        body = response.read(100_001)
        if len(body) > 100_000:
            raise ValueError('Unexpectedly large Office response')
        if response.status != 200:
            error = json.loads(body).get('error', '') if response.getheader('Content-Type', '').startswith('application/json') else ''
            raise ValueError(f'Office HTTP {response.status} for {symbol} at {as_of} {error[:180]}')
        actual = json.loads(body)
    finally:
        client.close()
    expected = dict(provider='flowless', symbol=symbol, priceKind='daily-close', market='IDX',
                    currency='IDR', date=row['date'], price=row['close'], volume=row['volume'])
    if actual.get('realtime') is not False or any(k not in actual or actual[k] != v for k, v in expected.items()):
        raise ValueError(f'Office differs from the local Flowless record for {symbol} at {as_of}')


def main():
    import duckdb
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', type=Path, required=True)
    parser.add_argument('--symbol', action='append')
    parser.add_argument('--as-of', action='append', required=True, type=date.fromisoformat)
    parser.add_argument('--office-port', type=int, choices=(4173, 4174))
    args = parser.parse_args()
    before = args.database.stat()
    results = []
    with duckdb.connect(str(args.database), read_only=True) as connection:
        for symbol in args.symbol or ['BBCA']:
            for as_of in args.as_of:
                data = connection.execute(
                    'SELECT trade_date, close, volume FROM fact_daily '
                    'WHERE ticker=? AND trade_date<=? ORDER BY trade_date DESC LIMIT 1',
                    [symbol, as_of]).fetchone()
                row = None if data is None else dict(date=data[0].isoformat(), close=data[1], volume=data[2])
                results.append(dict(symbol=symbol, as_of=as_of.isoformat(), row=row))
    # Release the database before network I/O so scheduled updates can proceed.
    if args.office_port:
        for record in results:
            check_office(args.office_port, **record)
    after = args.database.stat()
    unchanged = before.st_size == after.st_size and before.st_mtime_ns == after.st_mtime_ns
    result = results[0] if len(results) == 1 else {'records': results}
    if len(results) == 1 and not args.office_port:
        result.pop('as_of')
    if args.office_port:
        result['office_matches'] = len(results)
    print(json.dumps(dict(result, read_only=True, file_metadata_unchanged=unchanged)))
    if not unchanged:
        raise SystemExit('Database changed during verification. Repeat after the data update finishes.')


if __name__ == '__main__':
    main()
