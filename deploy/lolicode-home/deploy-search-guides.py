#!/usr/bin/env python3
"""Publish the reviewed 2026-11-11 search guides without moving existing assets."""

from concurrent.futures import ThreadPoolExecutor
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET


BATCH = '20261111-search-guides-v1'
MANIFEST_SHA = '55c90caabb806d28e3875db884e9639ee377804a927b52ef3adebb6b06714c9c'
BASE = Path('/var/www/lolicode-site/releases/20261028-ai-discovery-v1')
SITE = BASE.with_name(BATCH)
PAYLOAD = Path('/root/lolicode-' + BATCH)
MAIN = Path('/etc/nginx/sites-available/lolicode.conf')
TEST = Path('/etc/nginx/sites-available/test.conf')
SNIPPET = Path('/etc/nginx/snippets/lolicode-home-production-20261016-home-v3.conf')
PREVIEW = Path('/etc/nginx/snippets/lolicode-search-guides-preview-20261111.conf')
LOCK = Path('/run/lock/lolicode-forum-maintenance.lock')
FLAG = Path('/var/www/ops/MAINTENANCE_ON')
MAIN_SHA = '53513f0be19f511936092f6b32e17efe84b840f3b6547a877d80b705a764fe6d'
TEST_SHA = '7b100ffa18ac9aeb7b6df73553e07f60b13991ad938fe2587162acb74766d321'
SNIPPET_SHA = 'c73161464e37c9a575f196ab83e3292be7be4dc776081ebb0b2de9d79554286a'
GUIDES = ('anime-ai', 'ai-roleplay', 'windows-ai-coding')
CSS = 'desktop-assets/search-guides.css'
ROUTES = {'/': 'index.html', '/sitemap-desktop.xml': 'sitemap-desktop.xml', '/' + CSS: CSS,
          **{f'/guides/{slug}/': f'guides/{slug}/index.html' for slug in GUIDES}}
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; "
       "connect-src 'self'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'")
NS = '{http://www.sitemaps.org/schemas/sitemap/0.9}'


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def plain(path):
    require(stat.S_ISREG(path.lstat().st_mode) and path.resolve() == path, f'Not a plain file: {path}')
    return path.read_bytes()


def checked(path, digest):
    data = plain(path)
    require(sha(data) == digest, f'Baseline changed: {path}')
    return data


def atomic(path, data, mode):
    require(not path.is_symlink() and path.parent.resolve() == path.parent, f'Unsafe target: {path}')
    fd, name = tempfile.mkstemp(prefix='.' + path.name + '.', dir=path.parent)
    temp = Path(name)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fchmod(stream.fileno(), mode)
            os.fsync(stream.fileno())
        os.replace(temp, path)
        directory_fd = os.open(path.parent, os.O_DIRECTORY)
        try:
            os.fsync(directory_fd)
        finally:
            os.close(directory_fd)
    finally:
        temp.unlink(missing_ok=True)


def immutable(path, data, mode=0o600):
    if path.exists() or path.is_symlink():
        require(plain(path) == data, f'Immutable file differs: {path}')
    else:
        atomic(path, data, mode)


def payload():
    manifest = json.loads(checked(PAYLOAD / 'manifest.json', MANIFEST_SHA))
    require(manifest['batch'] == BATCH and set(manifest['files']) == set(ROUTES.values()), 'Unexpected payload list')
    files = {name: checked(PAYLOAD / 'home' / name, digest) for name, digest in manifest['files'].items()}
    root = ET.fromstring(files['sitemap-desktop.xml'])
    locs = [entry.findtext(NS + 'loc') for entry in root.findall(NS + 'url')]
    require(locs == ['https://lolicode.com/'] + [f'https://lolicode.com/guides/{slug}/' for slug in GUIDES],
            'Unexpected sitemap URLs')
    return files


def stage(files):
    for name, data in files.items():
        path = SITE / name
        path.parent.mkdir(parents=True, exist_ok=True)
        immutable(path, data, 0o644)
    require({p.relative_to(SITE).as_posix() for p in SITE.rglob('*') if p.is_file()} == set(files),
            'Unexpected new release inventory')


def replace_once(source, before, after):
    require(source.count(before) == 1, 'Missing or ambiguous route marker')
    return source.replace(before, after)


def owned_location(config, route):
    pattern = rb'(?ms)^location ' + re.escape(route.encode()) + rb' \{\n.*?^\}\n'
    blocks = re.findall(pattern, config)
    require(len(blocks) == 1, f'Unexpected location count: {route}')
    return blocks[0]


def production_config(original):
    marker = b'# Public, fixed upstream only.'
    head, tail = original.split(marker, 1)
    old_root, new_root = str(BASE).encode(), str(SITE).encode()
    for route in ('/', '/sitemap-desktop.xml'):
        before = f'location = {route} {{\n    root '.encode() + old_root + b';'
        head = replace_once(head, before, before.replace(old_root, new_root))
    blocks = []
    for slug in GUIDES:
        route = f'/guides/{slug}'
        blocks.append(f'''location = {route} {{
    return 301 {route}/;
}}
location = {route}/ {{
    root {SITE};
    try_files {route}/index.html =404;
    default_type text/html;
    add_header Cache-Control "no-cache" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy same-origin always;
    add_header Content-Security-Policy "{CSP}" always;
}}
''')
    blocks.append(f'''location = /{CSS} {{
    alias {SITE}/{CSS};
    types {{ }}
    default_type text/css;
    add_header Cache-Control "public, max-age=3600" always;
    add_header X-Content-Type-Options nosniff always;
}}
''')
    return head + ('\n'.join(blocks) + '\n').encode() + marker + tail


def preview_config(original):
    updated = production_config(original)
    routes = ['= /', '^~ /desktop-assets/', '= /sitemap-desktop.xml', '= /' + CSS,
              '= /downloads/updates/latest.json']
    routes += [f'= /guides/{slug}{suffix}' for slug in GUIDES for suffix in ('', '/')]
    blocks = []
    for route in routes:
        block = owned_location(updated, route)
        blocks.append(block[:-2] + b'    add_header X-Robots-Tag "noindex, nofollow" always;\n}\n')
    return b'\n'.join(blocks)


def reload_nginx():
    subprocess.run(['nginx', '-t'], check=True)
    subprocess.run(['systemctl', 'reload', 'nginx'], check=True)
    time.sleep(1.3)


def swap(path, before, after):
    require(plain(path) == before, f'Concurrent configuration change: {path}')
    mode = stat.S_IMODE(path.stat().st_mode)
    atomic(path, after, mode)
    try:
        reload_nginx()
    except BaseException:
        require(plain(path) == after, 'Rollback blocked by concurrent config change')
        atomic(path, before, mode)
        reload_nginx()
        raise


def verify(host, files, preview):
    def get(item):
        route, digest, kind = item
        url = 'https://' + host + route
        with urlopen(Request(url, headers={'User-Agent': 'LoliCodeGuideVerification/1.0'}), timeout=10) as response:
            require(response.status == 200 and response.url == url, f'Unexpected response: {route}')
            if digest:
                require(sha(response.read(2 * 1024 * 1024)) == digest, f'Response bytes differ: {route}')
            if kind:
                require(response.headers.get_content_type() == kind, f'Wrong content type: {route}')
                require(('noindex' in (response.headers.get('X-Robots-Tag') or '').lower()) == preview,
                        f'Wrong indexing policy: {route}')
            if kind == 'text/html':
                require(response.headers.get('Content-Security-Policy') == CSP, f'CSP differs: {route}')
        return route

    requests = [(route, sha(files[name]), 'application/xml' if name.endswith('.xml') else
                 'text/css' if name.endswith('.css') else 'text/html') for route, name in ROUTES.items()]
    requests += [
        ('/desktop-assets/site.css?v=a72350d4466ec249', 'a72350d4466ec249ccc34c0e58f91bccd7e0fbe159632d800e97d3a64e0de4da', None),
        ('/desktop-assets/companion.webp', 'c22070262de0607fc52d1a0440de42c6acd41a061c37cb68b5f4b0189b495f78', None),
        ('/desktop-assets/workbench-cream.jpg', 'acdafe8f739222a2cfa947e3a779c141d8edfcf93e3a3db5056ac3737ab52443', None),
        ('/downloads/updates/latest.json', None, None),
        ('/all', None, None), ('/api', None, None), ('/feed', None, None),
        ('/sitemap.xml', None, None), ('/sitemap-0.xml', None, None),
    ]
    if not preview:
        requests += [('/robots.txt', '6f18dcfe23f8d905e1f034b17714c45eb994e3f1b006128c3126070c9341acb7', None),
                     ('/desktop-assets/preview-1.0.7-20261107/index.html',
                      '325d61a90e7c7416c2e6b67743b75b4be595b542e11889491a66634f747f2de8', None)]
    with ThreadPoolExecutor(max_workers=5) as pool:
        return list(pool.map(get, requests))


def proof(name, value):
    immutable(PAYLOAD / name, (json.dumps(value, sort_keys=True) + '\n').encode())
    print(json.dumps(value), flush=True)


def run(action):
    checked(MAIN, MAIN_SHA)
    before = checked(PAYLOAD / 'production.before', SNIPPET_SHA) if action == 'rollback' else checked(SNIPPET, SNIPPET_SHA)
    files = payload()
    next_config = production_config(before)
    if action == 'rollback':
        checked(TEST, TEST_SHA)
        swap(SNIPPET, next_config, before)
        print('Production configuration restored')
        return
    anchor = b'    include /etc/nginx/snippets/forum-test-noindex-locations.conf;'
    if action in ('verify-preview', 'restore-preview'):
        saved = checked(PAYLOAD / 'test.before', TEST_SHA)
        expected = replace_once(saved, anchor, f'    include {PREVIEW};\n'.encode() + anchor)
        require(plain(TEST) == expected and plain(PREVIEW) == preview_config(before), 'Preview configuration drifted')
        if action == 'verify-preview':
            checks = verify('test.lolicode.com', files, True)
            proof('preview.json', {'manifest': MANIFEST_SHA, 'checks': checks})
        else:
            swap(TEST, expected, saved)
            checked(TEST, TEST_SHA)
            print('Test configuration restored')
        return
    original_test = checked(TEST, TEST_SHA)
    if action == 'preview':
        stage(files)
        immutable(PREVIEW, preview_config(before), 0o644)
        immutable(PAYLOAD / 'test.before', original_test)
        expected = replace_once(original_test, anchor, f'    include {PREVIEW};\n'.encode() + anchor)
        swap(TEST, original_test, expected)
        print('Test preview ready')
        return
    require(action == 'production', 'Unknown deployment action')
    require(json.loads(plain(PAYLOAD / 'preview.json'))['manifest'] == MANIFEST_SHA, 'Exact manifest lacks preview proof')
    stage(files)
    immutable(PAYLOAD / 'production.before', before)
    immutable(PAYLOAD / 'production.after', next_config)
    swap(SNIPPET, before, next_config)
    try:
        checks = verify('lolicode.com', files, False)
    except BaseException:
        swap(SNIPPET, next_config, before)
        raise
    proof('production.json', {'manifest': MANIFEST_SHA, 'snippet': sha(next_config), 'checks': checks})


if __name__ == '__main__':
    allowed = {'preview', 'verify-preview', 'restore-preview', 'production', 'rollback'}
    require(os.geteuid() == 0 and len(sys.argv) == 2 and sys.argv[1] in allowed, 'Expected explicit action as root')
    require(PAYLOAD.resolve() == PAYLOAD and PAYLOAD.stat().st_uid == 0 and
            stat.S_IMODE(PAYLOAD.stat().st_mode) == 0o700, 'Expected private payload')
    with LOCK.open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        require(not FLAG.exists() and not FLAG.is_symlink(), 'Existing maintenance mode left unchanged')
        run(sys.argv[1])
