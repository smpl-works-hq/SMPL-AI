"""Installed update rehearsal for a clean, disposable GitHub-hosted Windows VM."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.request

import portable

if (os.environ.get('GITHUB_ACTIONS') != 'true' or os.environ.get('RUNNER_ENVIRONMENT') != 'github-hosted'
        or sys.platform != 'win32'):
    raise SystemExit('Only for disposable GitHub-hosted Windows runners')
base = Path(os.environ['APPDATA']) / 'SMPL AI'
if base.exists():
    raise SystemExit('Refusing to use existing SMPL state')

root = Path(tempfile.mkdtemp(dir=os.environ['RUNNER_TEMP']))
install = root / 'SMPL AI'
tools = install / 'resources/smpl'
tools.mkdir(parents=True)
(install / 'SMPL AI.exe').write_text('previous version fixture')
for file in ('swap.ps1', 'version.json'):
    shutil.copyfile(Path(__file__).parent / file, tools / file)
with urllib.request.urlopen('https://github.com/sigstore/cosign/releases/download/v3.1.6/cosign-windows-amd64.exe', timeout=120) as r:
    with (tools / 'cosign.exe').open('wb') as f:
        shutil.copyfileobj(r, f)

portable.HERE = tools
portable.VERSION = {**portable.VERSION, 'version': '0.0.0'}
update = portable.check()
if not update['updateAvailable']:
    raise SystemExit('No published update')
print('Verifying and staging', update['latestTag'], flush=True)
stage = Path(portable.stage(update['latestTag'])['folder'])
try:
    subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned',
                    '-File', str(stage / 'swap.ps1'), '-Owner', '2147483600', '-Install', str(install)],
                   check=True, timeout=360)
    if 'Verified desktop and backend' not in (base / 'update.log').read_text(encoding='utf-8'):
        raise RuntimeError('No confirmed launch')
    print('SMPL AI loaded the renderer and agent successfully')
    subprocess.run([str(install / 'smpl-ai.cmd'), '--version'], check=True, timeout=75, cwd=install)
finally:
    for log in (base / 'update.log', base / 'agent/logs/desktop.log', root / 'rollback.log'):
        if log.is_file():
            print('\n'.join(log.read_text(encoding='utf-8', errors='replace').splitlines()[-12:])[:2000])
