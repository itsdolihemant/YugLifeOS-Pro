"""Copy the live web app into the APK's assets/www so the phone runs it offline."""
import shutil
import sys
import urllib.request
from pathlib import Path

BASE = 'https://itsdolihemant.github.io/YugLifeOS-Pro/'
OUT = Path(__file__).resolve().parent.parent / 'app/src/main/assets/www'
PAGES = ['index.html', 'vault/index.html']

if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'yuglifeos-build'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


import re
todo = list(PAGES)
seen = set()
while todo:
    rel = todo.pop(0)
    if rel in seen:
        continue
    seen.add(rel)
    try:
        data = get(BASE + rel)
    except Exception as e:
        print('skip', rel, str(e)[:60])
        continue
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    if rel.endswith('.html'):
        html = data.decode('utf-8', 'replace')
        for ref in set(re.findall(r'(?:src|href)="([^"]+)"', html)):
            if ref.startswith(('http', '#', 'data:')) or ref.endswith('.apk'):
                continue
            if '$' in ref or '{' in ref or '}' in ref:
                continue  # a template string inside the page's own script, not a file
            ref = ref.split('?')[0]
            base_dir = str(Path(rel).parent)
            target = ref if base_dir in ('.', '') else str(Path(base_dir) / ref)
            todo.append(target.lstrip('./'))

print('files:', len(seen))
