"""Copy the live web app into the APK's assets/www so the phone runs it offline.

History, because each step here was a real failure:
 - The first version crawled outward from index.html and vault/index.html, following only
   src/href attributes. Every tool page the app opens by route is reached from JavaScript, so
   none of them were copied and the phone showed ERR_FILE_NOT_FOUND for diary and calculator.
 - The second downloaded every file from the published site one by one. GitHub Pages takes
   about a minute to republish, so a build that started in that minute copied a file list from
   one commit and file bodies from another.
 - The third read every file from raw.githubusercontent.com, which rate-limits a shared runner
   IP (HTTP 403) after a few hundred requests.

So now: one request for the whole repository archive, unpacked locally. Nothing to rate-limit,
no publish lag, and the file list and the file bodies always come from the same commit.
"""
import io
import json
import pathlib
import re
import shutil
import sys
import tarfile
import urllib.request

REPO = 'itsdolihemant/YugLifeOS-Pro'
BRANCH = 'main'
ARCHIVE = 'https://codeload.github.com/%s/tar.gz/refs/heads/%s' % (REPO, BRANCH)
OUT = pathlib.Path(__file__).resolve().parent.parent / 'app/src/main/assets/www'

# not part of the web app that runs on the phone
SKIP_PREFIX = ('android/', '.github/', 'pro/', 'apk-assets/')
WEB_EXT = {
    '.html', '.js', '.css', '.json', '.webmanifest', '.txt',
    '.png', '.jpg', '.jpeg', '.svg', '.ico', '.webp', '.gif',
    '.woff', '.woff2', '.ttf', '.mp3', '.wav',
}

MUST_HAVE = [
    'index.html',
    'vault/index.html',
    'diary/index.html',
    'calculator/index.html',
    'calendar/index.html',
    'contacts/index.html',
    'finance/app.20261215p.html',
    'resume-builder/index.html',
    'site/worktime-pro/index.html',
    'site/yugpdf/index.html',
    'assets/health-logo-128.jpg',
    'assets/yugfinance-logo-128.jpg',
    'assets/yugtime-logo-128.jpg',
    'assets/vault-logo-128.jpg',
]


def fetch(url, timeout=180, tries=3):
    import time
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'yuglifeos-build'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:
            last = e
            time.sleep(3 * (attempt + 1))
    raise last


def main():
    print('downloading the repository archive (%s)' % BRANCH)
    blob = fetch(ARCHIVE)
    print('archive: %.1f MB' % (len(blob) / 1024 / 1024))

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    copied = 0
    total = 0
    with tarfile.open(fileobj=io.BytesIO(blob), mode='r:gz') as tar:
        for member in tar.getmembers():
            if not member.isfile():
                continue
            # strip the leading "repo-branch/" directory
            name = member.name.split('/', 1)[1] if '/' in member.name else ''
            if not name or name.startswith(SKIP_PREFIX):
                continue
            if pathlib.Path(name).suffix.lower() not in WEB_EXT:
                continue
            data = tar.extractfile(member).read()
            p = OUT / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
            copied += 1
            total += len(data)

    # A page that points at "/assets/..." is asking the server's root. On the phone the root is
    # the file system, so the style never loads and the tool renders bare. Point it at the copy
    # that is actually in the bundle. Also drop crossorigin: a file:// page has no origin, so a
    # CORS request is refused and a marked stylesheet silently never applies (Finance did this).
    have = {str(p.relative_to(OUT)) for p in OUT.rglob('*') if p.is_file()}
    repaired = 0
    for page in OUT.rglob('*.html'):
        rel = str(page.relative_to(OUT))
        here = str(pathlib.Path(rel).parent)
        depth = 0 if here in ('.', '') else len(pathlib.Path(here).parts)
        text = page.read_text(encoding='utf-8', errors='replace')
        changed = False
        for m in set(re.findall(r'(?:href|src)="/([^"]+)"', text)):
            target = m.split('?')[0]
            candidates = [(target, str(pathlib.Path(here) / target) if depth else target)]
            if depth:
                candidates.append(('../' * depth + target, target))
            for url, key in candidates:
                if str(pathlib.Path(key)) in have:
                    text = text.replace('"/' + m + '"', '"' + url + '"')
                    changed = True
                    break
        stripped = re.sub(r'\s+crossorigin(="[^"]*")?', '', text)
        if stripped != text:
            text = stripped
            changed = True
        if changed:
            page.write_text(text, encoding='utf-8')
            repaired += 1

    print('copied %d files, %.1f MB' % (copied, total / 1024 / 1024))
    print('pages repaired for offline paths: %d' % repaired)
    dirs = sorted({str(pathlib.Path(str(p.relative_to(OUT))).parent) for p in OUT.rglob('*') if p.is_file()})
    print('directories: %s' % ', '.join(dirs))

    missing = [m for m in MUST_HAVE if not (OUT / m).exists()]
    for m in missing:
        print('MISSING %s' % m)
    if missing:
        print('FAIL: the web app is not complete in the APK')
        sys.exit(1)
    print('OK: the whole web app is in assets/www')


if __name__ == '__main__':
    main()
