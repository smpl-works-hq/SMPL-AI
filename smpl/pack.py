"""Assemble an unpacked Electron+agent build into Windows release assets."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import urllib.request
import zipfile

from portable import COSIGN_SHA, MANIFEST, PROJECT, VERSION

ROOT = Path(__file__).resolve().parents[1]
PART = 1900 * 1024**2
ZIP = 'SMPL-AI-Windows-x64.zip'


def assemble(folder: Path, out: Path):
    if not (folder / 'SMPL AI.exe').is_file():
        raise ValueError(f'No portable executable in {folder}')
    resources = folder / 'resources'
    runtime = json.loads((resources / 'install-stamp.json').read_bytes())['runtime']
    agent = resources / 'agent-payload'
    python = agent / runtime['storePython']
    cli = agent / runtime['commands']['hermes']
    if not python.is_file() or not cli.is_file():
        raise ValueError('Missing Python or CLI')
    tools = resources / 'smpl'
    tools.mkdir(exist_ok=True)
    for name in ['version.json', 'portable.py', 'swap.ps1']:
        shutil.copyfile(ROOT / 'smpl' / name, tools / name)
    shutil.copyfile(ROOT / 'LICENSE', folder / 'LICENSE-SMPL-AI.txt')
    (folder / 'smpl-ai.cmd').write_text(
        '@echo off\nsetlocal\nset "HERMES_HOME=%APPDATA%\\SMPL AI\\agent"\n'
        'if /I "%~1"=="update" (echo Use Settings - Software Updates in SMPL AI. & exit /b 0)\n'
        f'"%~dp0{cli.relative_to(folder)}" %*\nexit /b %errorlevel%\n', encoding='ascii')
    binary = tools / 'cosign.exe'
    with urllib.request.urlopen('https://github.com/sigstore/cosign/releases/download/v3.1.6/cosign-windows-amd64.exe', timeout=120) as source:
        with binary.open('wb') as dest:
            shutil.copyfileobj(source, dest)
    with binary.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != COSIGN_SHA:
            raise ValueError('Cosign checksum failed')
    with urllib.request.urlopen('https://raw.githubusercontent.com/sigstore/cosign/v3.1.6/LICENSE',timeout=40) as license_file:
        (tools / 'COSIGN-LICENSE').write_bytes(license_file.read())
    subprocess.run([str(python), '-I', '-c', 'import sys, sqlite3, ssl, zipfile; assert sys.version_info >= (3, 11)'],
                   check=True, timeout=60)
    out.mkdir(parents=True, exist_ok=True)
    archive = out / ZIP
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=5) as z:
        for path in sorted(folder.rglob('*')):
            if path.is_file():
                z.write(path, 'SMPL AI/' + path.relative_to(folder).as_posix())
    parts = []
    size = archive.stat().st_size
    with archive.open('rb') as src:
        for index in range(1, (size + PART - 1) // PART + 1):
            name = ZIP if size <= PART else f'{ZIP}.{index:03d}'
            remaining = length = min(PART, size - (index - 1) * PART)
            digest = hashlib.sha256()
            dest = None if size <= PART else (out / name).open('wb')
            try:
                while remaining:
                    data = src.read(min(remaining, 1024**2))
                    if not data:
                        raise ValueError('Truncated zip')
                    digest.update(data)
                    if dest:
                        dest.write(data)
                    remaining -= len(data)
            finally:
                if dest:
                    dest.close()
            parts.append(dict(name=name, size=length, sha256=digest.hexdigest()))
    if size > PART:
        archive.unlink()
    manifest = dict(**VERSION, project=PROJECT, platform='windows-x64', parts=parts)
    (out / MANIFEST).write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print(f'Packed {size:,} bytes in {len(parts)} part(s)')


if __name__ == '__main__':
    assemble(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
