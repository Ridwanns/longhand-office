"""Publish public Yahoo screener responses through yfinance; no Office records read."""
import json, time
from datetime import datetime, timezone
from pathlib import Path
import yfinance as yf

def read_page(query, market, offset, expected):
    # Do not advance past an empty page or lower the original coverage target.
    for delay in (0, 2, 5):
        if delay:
            time.sleep(delay)
        try:
            response=yf.screen(query,offset=offset,size=250,sortField='ticker',sortAsc=True)
        except OSError as exc:
            # curl_cffi and requests both use OSError subclasses. Do not retry
            # policy, certificate, authentication or malformed response errors.
            if delay==5 or not (isinstance(exc, (TimeoutError,ConnectionError)) or
                               type(exc).__name__ in {'Timeout','ReadTimeout','ConnectTimeout','ConnectionError'}):
                raise
            print(f'{market} temporary {type(exc).__name__} at offset {offset}, retrying',flush=True)
            continue
        if not isinstance(response,dict) or not isinstance(response.get('quotes'),list):
            raise RuntimeError('Invalid Yahoo screener response for '+market)
        if response['quotes']:
            return response
        print(f'{market} screener empty at offset {offset}, expected {expected or response.get("total")}',flush=True)
    raise RuntimeError(f'Empty page before the reported screener total for {market} at offset {offset}')

output=Path('.pages-data');output.mkdir(exist_ok=True)
yf.set_tz_cache_location(str(Path('.tools/yfinance-cache').resolve()))
markets={'US':['NMS','NYQ','ASE','NGM','NCM','PCX','BTS'],'IDX':['JKT']}
result={'format':'longhand-yahoo-screener','version':1,'provider':'yfinance '+yf.__version__,'markets':{}}
for market,exchanges in markets.items():
    query=yf.EquityQuery('is-in',['exchange',*exchanges]) if len(exchanges)>1 else yf.EquityQuery('eq',['exchange',exchanges[0]])
    entries={};offset=0;pages=0;expected=None
    while expected is None or offset<expected:
        response=read_page(query,market,offset,expected)
        if expected is None: expected=response.get('total')
        if not isinstance(expected,int) or not 0<expected<=20000: raise RuntimeError('Invalid screener total')
        rows=response['quotes'];received=datetime.now(timezone.utc).isoformat()
        for q in rows:
            if isinstance(q,dict) and isinstance(q.get('symbol'),str): entries[q['symbol']]={'quote':q,'retrievedAt':received}
        offset+=len(rows);pages+=1;time.sleep(.2)
    result['markets'][market]={'reportedTotal':expected,'retrievedUnique':len(entries),'pages':pages,'entries':list(entries.values()),'query':query.to_dict()}
    print(json.dumps({'market':market,'reportedTotal':expected,'unique':len(entries),'pages':pages}),flush=True)
result['retrievedAt']=datetime.now(timezone.utc).isoformat()
stage=output/'screener.json.tmp'
stage.write_text(json.dumps(result,allow_nan=False,separators=(',',':')),encoding='utf8')
stage.replace(output/'screener.json')
