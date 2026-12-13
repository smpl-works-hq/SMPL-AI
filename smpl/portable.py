"""Portable updater. Run only from the shipped interpreter with -I."""
import hashlib
import json
import os
from pathlib import Path, PureWindowsPath
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import zipfile

PROJECT = 'smpl-works-hq/SMPL-AI'
ENGINE = 'NousResearch/hermes-agent'
RELEASES = f'https://github.com/{PROJECT}/releases'
MANIFEST = 'windows-x64.json'
HERE = Path(__file__).resolve().parent
VERSION = json.loads((HERE / 'version.json').read_text(encoding='utf-8'))
IDENTITY = f'https://github.com/{PROJECT}/.github/workflows/smpl.yml@refs/heads/main'
COSIGN_SHA = '0a5abb35f16b18266d6f3991cb69f8933c4449c1eafb475ae57bde554b273ddf'


def version(value):
    if not isinstance(value, str) or not re.fullmatch(r'v?(?:0|[1-9]\d{0,7})(?:\.(?:0|[1-9]\d{0,7})){2}', value):
        raise ValueError('Expected a stable version')
    return tuple(map(int, value.removeprefix('v').split('.')))


def fetch(url, limit, output=None):
    req = urllib.request.Request(url, headers={'User-Agent': 'SMPL-AI-Updater/' + VERSION['version']})
    with urllib.request.urlopen(req, timeout=40) as stream:
        if not stream.url.startswith('https://'):
            raise ValueError('Untrusted download transport')
        if output is None:
            data = stream.read(limit + 1)
            if len(data) > limit:
                raise ValueError('Metadata exceeded limit')
            return data
        digest = hashlib.sha256()
        total = 0
        while chunk := stream.read(1024 * 1024):
            total += len(chunk)
            if total > limit:
                raise ValueError('Oversize update')
            output.write(chunk)
            digest.update(chunk)
        if total != limit:
            raise ValueError('Incomplete update')
        return digest.hexdigest()


def github(path):
    return json.loads(fetch('https://api.github.com/repos/' + path, 2_000_000))


def latest(project):
    release = github(project + '/releases/latest')
    tag = release['tag_name']
    if release['draft'] or release['prerelease'] or not tag.startswith('v'):
        raise ValueError('Unsupported release channel')
    version(tag)
    return tag


def check():
    engine = latest(ENGINE)
    try:
        tag = latest(PROJECT)
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        tag = 'v' + VERSION['version']
    pending = version(engine) > version(VERSION['upstream'])
    ready = version(tag) > version(VERSION['version'])
    state = 'ready' if ready else 'current'
    if pending and not ready:
        blocked = github(PROJECT + '/issues?state=open&labels=upstream-blocked&per_page=50')
        state = 'blocked' if any(engine in issue['title'] for issue in blocked) else 'preparing'
    return dict(supported=True, updateAvailable=ready, currentVersion=VERSION['version'],
                latestTag=tag, channel='stable', smplState=state,
                smplEngine=VERSION['upstream'], smplLatestEngine=engine)


def verify_manifest(folder, tag):
    manifest = folder / MANIFEST
    bundle = folder / (MANIFEST + '.sigstore.json')
    for item in (manifest, bundle):
        item.write_bytes(fetch(f'{RELEASES}/download/{tag}/{item.name}', 512_000))
    verifier = HERE / 'cosign.exe'
    with verifier.open('rb') as binary:
        if hashlib.file_digest(binary, 'sha256').hexdigest() != COSIGN_SHA:
            raise ValueError('Verifier integrity check failed')
    subprocess.run([str(verifier), 'verify-blob', '--bundle', str(bundle),
                    '--certificate-identity', IDENTITY,
                    '--certificate-oidc-issuer', 'https://token.actions.githubusercontent.com',
                    str(manifest)], timeout=90, check=True, stdout=sys.stderr,
                   creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    data = json.loads(manifest.read_bytes())
    if data['project'] != PROJECT or data['platform'] != 'windows-x64' or 'v' + data['version'] != tag:
        raise ValueError('Wrong release identity')
    version(data['upstream'])
    return data


def download_archive(folder, tag, parts):
    if not 1 <= len(parts) <= 16:
        raise ValueError('Invalid update parts')
    archive = folder / 'download.zip'
    with archive.open('xb') as f:
        for index, part in enumerate(parts, 1):
            name = 'SMPL-AI-Windows-x64.zip' + (f'.{index:03d}' if len(parts) > 1 else '')
            if part['name'] != name or not 0 < part['size'] < 2**31:
                raise ValueError('Invalid release asset')
            if fetch(f'{RELEASES}/download/{tag}/{name}', part['size'], f) != part['sha256']:
                raise ValueError('Downloaded update failed its checksum')
    return archive


def extract(archive, target, info):
    with zipfile.ZipFile(archive) as z:
        if sum(item.file_size for item in z.infolist()) > 20 * 1024**3:
            raise ValueError('Archive exceeded extraction limit')
        for item in z.infolist():
            p = PureWindowsPath(item.filename)
            if (not p.parts or p.anchor or '..' in p.parts or ':' in item.filename or
                    '\\' in item.filename or any(name.endswith((' ', '.')) for name in p.parts)
                    or stat.S_ISLNK(item.external_attr >> 16)):
                raise ValueError('Invalid archive path')
        z.extractall(target)
    target = target / 'SMPL AI'
    actual = json.loads((target / 'resources/smpl/version.json').read_bytes())
    if not (target / 'SMPL AI.exe').is_file() or any(actual[key] != info[key] for key in VERSION):
        raise ValueError('Package identity mismatch')


def stage(tag):
    if not tag.startswith('v') or version(tag) <= version(VERSION['version']):
        raise ValueError('Refusing to reinstall or downgrade')
    app = HERE.parent.parent
    if app.name != 'SMPL AI' or not (app / 'SMPL AI.exe').is_file():
        raise ValueError('Only installed portable copies can update')
    folder = Path(tempfile.mkdtemp(prefix='.smpl-update-', dir=app.parent))
    try:
        info = verify_manifest(folder, tag)
        archive = download_archive(folder, tag, info['parts'])
        extract(archive, folder / 'new', info)
        archive.unlink()
        shutil.copyfile(HERE / 'swap.ps1', folder / 'swap.ps1')
        return {'folder': str(folder)}
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise


if __name__ == '__main__':
    try:
        result = check() if sys.argv[1:] == ['check'] else stage(sys.argv[2])
        print(json.dumps(result))
    except Exception as error:
        print(f'SMPL update failed: {error}', file=sys.stderr)
        sys.exit(1)
