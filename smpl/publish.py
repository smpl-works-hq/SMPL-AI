"""Run in the privileged release job, using the controller from main, never candidate code."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import urllib.request

REPO = 'smpl-works-hq/SMPL-AI'
ISSUER = 'https://token.actions.githubusercontent.com'
IDENTITY = f'https://github.com/{REPO}/.github/workflows/smpl.yml@refs/heads/main'
COSIGN_HASH = '318a99ade4156a0c4113aa983b46c0a0830fa7896a096c63121ee47b610a94c6'


def gh(*args):
    return subprocess.check_output(['gh', *args], text=True, timeout=1200).strip()


def head(ref):
    return gh('api', f'repos/{REPO}/git/ref/heads/{ref}', '--jq', '.object.sha')


def validate(root, tag, engine):
    manifest = root / 'windows-x64.json'
    data = json.loads(manifest.read_bytes())
    if (data['project'] != REPO or data['platform'] != 'windows-x64' or
            'v' + data['version'] != tag or data['upstream'] != engine or not 1 <= len(data['parts']) <= 16):
        raise ValueError('Unexpected release manifest')
    files = [manifest]
    for index, part in enumerate(data['parts'], 1):
        name = 'SMPL-AI-Windows-x64.zip' + (f'.{index:03d}' if len(data['parts']) > 1 else '')
        path = root / name
        if name != part['name'] or path.is_symlink() or path.stat().st_size != part['size']:
            raise ValueError('Invalid package layout')
        with path.open('rb') as binary:
            if hashlib.file_digest(binary, 'sha256').hexdigest() != part['sha256']:
                raise ValueError('Artifact checksum mismatch')
        files.append(path)
    return files


def sign(manifest):
    verifier = Path.cwd() / 'cosign'
    url = 'https://github.com/sigstore/cosign/releases/download/v3.1.6/cosign-linux-amd64'
    with urllib.request.urlopen(url, timeout=180) as source:
        verifier.write_bytes(source.read())
    with verifier.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != COSIGN_HASH:
            raise ValueError('Cosign checksum mismatch')
    verifier.chmod(0o700)
    bundle = str(manifest) + '.sigstore.json'
    subprocess.run([verifier, 'sign-blob', '-y', '--bundle', bundle, manifest], check=True, timeout=180)
    subprocess.run([verifier, 'verify-blob', '--bundle', bundle, '--certificate-identity', IDENTITY,
                    '--certificate-oidc-issuer', ISSUER, manifest], check=True, timeout=180)
    return bundle


def main():
    tag, base, candidate, branch, engine = (os.environ[k] for k in ('RELEASE', 'BASE', 'CANDIDATE', 'BRANCH', 'ENGINE'))
    if os.environ['GH_REPO'] != REPO or head('main') != base or os.environ['GITHUB_SHA'] != base:
        raise ValueError('Main changed during the build. Start a new run.')
    files = validate(Path('packages'), tag, engine)
    signature = sign(files[0])
    if branch:
        if head(branch) != candidate:
            raise ValueError('Integration branch changed during the build')
        gh('api', '-X', 'PATCH', f'repos/{REPO}/git/refs/heads/main', '-f', 'sha=' + candidate, '-F', 'force=false')
    if head('main') != candidate:
        raise ValueError('Unexpected main branch tip')
    notes = (f'SMPL AI for Windows x64, based on [Hermes {engine}](https://github.com/NousResearch/hermes-agent/releases/tag/{engine}).\n\n'
             'Extract the ZIP into a writable location. For split downloads put all numbered parts in one folder and open .001 with 7-Zip. '
             'Keep the SMPL AI folder intact and start SMPL AI.exe. Updates are signed by our release workflow. '
             'The executable has no Windows publisher certificate.')
    gh('release', 'create', tag, *files, signature, '--draft', '--target', candidate, '--title', 'SMPL AI ' + tag, '--notes', notes)
    gh('release', 'edit', tag, '--draft=false', '--latest')
    issues = gh('issue', 'list', '--state', 'open', '--label', 'upstream-blocked', '--json', 'number,title')
    for issue in json.loads(issues):
        if issue['title'] == 'SMPL compatibility check for ' + engine:
            gh('issue', 'close', str(issue['number']))


if __name__ == '__main__':
    main()
