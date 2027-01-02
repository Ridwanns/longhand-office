"""Extract the archived public fields used for the two research replays.
Usage: python scripts/extract-signal-vintages.py december18.tar december26.tar output-directory
Requires the dated trading-data objects locally. Reads no current membership list.
"""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tarfile

SOURCES = [
    ('6fb23e576ce21706ee8af045eae80bb7fd5d8be7', '2026-12-18'),
    ('8dfd882e63ca34ff4c4bb5a822941eaf1b20595f', '2026-12-26'),
]
MARKS = '41e84386757b209827b4c35ed1e66156525ca107'


def extract(output, commit, day, archive=None):
    dest = output / day
    dest.mkdir(parents=True, exist_ok=True)
    if archive:
        with tarfile.open(archive, 'r:') as tar:
            for name in ('fundamentals', 'market-history', 'manifest'):
                matches = [m for m in tar if m.name.removeprefix('./') == 'data/' + name + '.json']
                if len(matches) != 1 or not matches[0].isfile():
                    raise ValueError(name)
                (dest / (name + '.json')).write_bytes(tar.extractfile(matches[0]).read())
    stamp = subprocess.check_output(['git', 'log', '-1', '--format=%ct', commit], text=True).strip()
    screen = json.loads(subprocess.check_output(['git', 'show', commit + ':screener.json']))
    (dest / 'screener.json').write_text(json.dumps(screen), encoding='utf8')
    index = json.loads(subprocess.check_output(['git', 'show', commit + ':index.json']))
    with subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        with (dest / 'bars.ndjson').open('w', encoding='utf8', newline='\n') as out:
            for symbol in sorted(index):
                proc.stdin.write((commit + ':bars/' + symbol + '.json\n').encode())
                proc.stdin.flush()
                header = proc.stdout.readline().split()
                if header[1] != b'blob':
                    raise ValueError(symbol)
                buf = proc.stdout.read(int(header[2]) + 1)
                tail = buf.strip().rsplit(b'\n', 62)[-61:]
                bars = [json.loads(line) for line in tail]
                if bars[-1][0] != index[symbol]:
                    raise ValueError(symbol)
                out.write(json.dumps([symbol, bars], separators=(',', ':')) + '\n')
        proc.stdin.close()
    if proc.returncode:
        raise RuntimeError('git cat-file failed')
    digests = {f.name: hashlib.sha256(f.read_bytes()).hexdigest()
               for f in sorted(dest.iterdir()) if f.name in ('fundamentals.json','market-history.json','manifest.json','bars.ndjson','screener.json')}
    (dest/'source.json').write_text(json.dumps(dict(commit=commit, stamp=int(stamp), digests=digests)), encoding='utf8')
    print(day, screen['dates'], len(index), flush=True)


if __name__ == '__main__':
    first, second, folder = sys.argv[1:]
    for (rev, date), source in zip(SOURCES, (first, second)):
        extract(Path(folder), rev, date, source)
    extract(Path(folder), MARKS, 'marks')
