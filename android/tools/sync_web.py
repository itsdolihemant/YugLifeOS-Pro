"""Copy the live web app into the APK's assets/www so the phone runs it offline.

The old version crawled outward from index.html and vault/index.html, following only
src/href attributes in HTML. Every tool page the app opens by route (diary/index.html,
calculator/index.html, finance, calendar, contacts, resume-builder) is reached from
JavaScript, not from an attribute, so none of them were copied - the app then opened
file:///android_asset/www/diary/index.html and got ERR_FILE_NOT_FOUND. The same gap left
the icon files that the app names in JavaScript out of the bundle.

So: mirror the whole site tree from the repository instead of guessing, and fail loudly if
anything is missing. A partial sync that still exits 0 is worse than no sync.
"""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

REPO = 'itsdolihemant/YugLifeOS-Pro'
BRANCH = 'main'
# Raw from the repository, not the published site: Pages takes a minute to republish, and a
# build that starts in that minute would copy a file list from one commit and file bodies
# from another - which is how a page ends up pointing at a bundle that is not there yet.
BASE = 'https://raw.githubusercontent.com/itsdolihemant/YugLifeOS-Pro/main/'
OUT = Path(__file__).resolve().parent.parent / 'app/src/main/assets/www'

# not part of the web app that runs on the phone
SKIP_PREFIX = ('android/', '.github/', 'pro/', 'apk-assets/')
WEB_EXT = {
    '.html', '.js', '.css', '.json', '.webmanifest', '.txt',
    '.png', '.jpg', '.jpeg', '.svg', '.ico', '.webp', '.gif',
    '.woff', '.woff2', '.ttf', '.mp3', '.wav',
}

# pages the app opens by route: if any of these is missing the build must stop
MUST_HAVE = [
    'index.html',
    'vault/index.html',
    'diary/index.html',
    'calculator/index.html',
    'calendar/index.html',
    'contacts/index.html',
    'finance/index.html',
    'resume-builder/index.html',
    'assets/health-logo-128.jpg',
    'assets/yugfinance-logo-128.jpg',
    'assets/yugtime-logo-128.jpg',
    'assets/vault-logo-128.jpg',
]


def fetch(url, timeout=90, tries=4):
    # GitHub Pages answers 503 now and then while it is republishing. A transient miss must
    # not fail the build, but a file that is really gone still must - so retry, then raise.
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'yuglifeos-build'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:
            last = e
            time.sleep(1.5 * (attempt + 1))
    raise last


def site_paths():
    tree = json.loads(fetch(
        'https://api.github.com/repos/%s/git/trees/%s?recursive=1' % (REPO, BRANCH)).decode('utf-8'))
    if tree.get('truncated'):
        print('FAIL: the repository tree came back truncated')
        sys.exit(1)
    out = []
    for item in tree['tree']:
        if item['type'] != 'blob':
            continue
        path = item['path']
        if path.startswith(SKIP_PREFIX):
            continue
        if Path(path).suffix.lower() not in WEB_EXT:
            continue
        out.append((path, item.get('size', 0)))
    return out


def main():
    paths = site_paths()
    print('the repository holds %d web files' % len(paths))

    if OUT.exists():
        import shutil
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    failed = []
    total = 0
    for path, size in paths:
        try:
            data = fetch(BASE + path)
        except Exception as e:
            failed.append((path, str(e)[:80]))
            continue
        if size and len(data) != size:
            failed.append((path, 'size %d, expected %d' % (len(data), size)))
            continue
        p = OUT / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        total += len(data)

    # A page inside a subfolder that points at "/assets/..." is asking the server's root.
    # On the phone the root is the file system, so that style never loads and the tool renders
    # bare. Point it at the copy that is actually in the bundle.
    have = {str(p.relative_to(OUT)) for p in OUT.rglob('*') if p.is_file()}
    fixed = 0
    for page in OUT.rglob('*.html'):
        rel = str(page.relative_to(OUT))
        here = str(Path(rel).parent)
        text = page.read_text(encoding='utf-8', errors='replace')
        changed = False
        for m in set(re.findall(r'(?:href|src)="/([^"]+)"', text)):
            target = m.split('?')[0]
            depth = 0 if here in ('.', '') else len(Path(here).parts)
            # a URL that works from this page, and the file in the bundle it must land on
            candidates = [(target, str(Path(here) / target) if depth else target)]
            if depth:
                candidates.append(('../' * depth + target, target))
            for url, key in candidates:
                if str(Path(key)) in have:
                    text = text.replace('"/' + m + '"', '"' + url + '"')
                    changed = True
                    break
        # A stylesheet or script marked crossorigin is fetched as a CORS request. Inside the APK
        # the page and its files are the same place on disk, and a file:// page has no origin, so
        # the request is refused and the tool renders bare - Finance did exactly that. The
        # attribute buys nothing here, so it goes.
        stripped = re.sub(r'\s+crossorigin(="[^"]*")?', '', text)
        if stripped != text:
            text = stripped
            changed = True
        if changed:
            page.write_text(text, encoding='utf-8')
            fixed += 1
    print('pages with a root-relative path repaired: %d' % fixed)

    written = sorted(str(p.relative_to(OUT)) for p in OUT.rglob('*') if p.is_file())
    print('copied %d files, %.1f MB' % (len(written), total / 1024 / 1024))
    dirs = sorted({str(Path(w).parent) for w in written})
    print('directories: %s' % ', '.join(dirs))

    missing = [m for m in MUST_HAVE if not (OUT / m).exists()]
    for path, why in failed:
        print('FAILED %s (%s)' % (path, why))
    for m in missing:
        print('MISSING %s' % m)
    if failed or missing:
        print('FAIL: the web app is not complete in the APK')
        sys.exit(1)
    print('OK: the whole web app is in assets/www')


if __name__ == '__main__':
    main()
