"""Import a stable upstream tag into a staging branch. Never publish from this job."""
import json
import os
from pathlib import Path
import re
import subprocess as sp
import tempfile
from brand import branded, refresh
from portable import version, ENGINE, VERSION

GITHUB = 'https://github.com/' + ENGINE + '.git'


def cmd(*args, check=True, env=None):
    return sp.run(args, text=True, stdout=sp.PIPE, check=check, timeout=600, env=env).stdout.strip()


def git(*args):
    return cmd('git', *args)


def output(**values):
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as f:
        for name, value in values.items():
            print(f'{name}={value}', file=f)


def automatic_resolution(path):
    # A translated label may have changed on both sides. Replay only when our
    # entire edit was the deterministic branding substitution.
    try:
        blobs = [sp.check_output(['git', 'show', f':{n}:{path}'], stderr=sp.DEVNULL,
                                 timeout=15).decode('utf-8') for n in (1, 2, 3)]
    except (sp.CalledProcessError, UnicodeDecodeError):
        return False
    if branded(path, blobs[0]) != blobs[1] or Path(path).is_symlink():
        return False
    Path(path).write_bytes(branded(path, blobs[2]).encode())
    git('add', '--', path)
    return True


def integrate(commit, tag):
    branch = 'sync/hermes-' + tag
    git('switch', '-c', branch)
    merged = sp.run(['git', 'merge', '--no-commit', '--no-ff', commit], timeout=300)
    if not Path('.git/MERGE_HEAD').exists():
        raise RuntimeError(f'No merge candidate (exit {merged.returncode})')
    # Distribution workflows, release policy and trust roots must never be imported.
    git('restore', '--source=HEAD', '--staged', '--worktree', '--', '.github', 'smpl')
    for name in ('README.md', 'README.zh-CN.md', 'README.es.md', 'README.ur-pk.md'):
        if git('ls-files', '--', name):
            git('restore', '--source=HEAD', '--staged', '--worktree', '--', name)
    unresolved = [p for p in git('diff', '--name-only', '--diff-filter=U').splitlines() if not automatic_resolution(p)]
    if unresolved:
        raise RuntimeError('Manual upstream merge needed: ' + ', '.join(unresolved[:20]))
    refresh()
    a, b, c = version(VERSION['version'])
    release = dict(version=f'{a}.{b}.{c+1}', upstream=tag, commit=commit)
    Path('smpl/version.json').write_text(json.dumps(release, indent=2) + '\n', encoding='utf-8')
    git('add', '-u')
    git('commit', '-m', 'Integrate Hermes ' + tag + ' for SMPL AI ' + release['version'])
    if git('diff', '--name-only', 'HEAD^1', 'HEAD', '--', '.github'):
        raise RuntimeError('Unexpected workflow changes')
    return branch, release['version']


def main():
    git('config', 'user.name', 'SMPL Works')
    git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com')
    original = git('rev-parse', 'HEAD')
    upstream = json.loads(cmd('gh', 'api', f'repos/{ENGINE}/releases/latest'))
    tag = upstream['tag_name']
    if upstream['prerelease'] or upstream['draft'] or not tag.startswith('v'):
        raise ValueError('Expected stable release')
    version(tag)
    output(engine=tag, base=original)
    if version(tag) <= version(VERSION['upstream']):
        current = 'v' + VERSION['version']
        if git('ls-remote', '--tags', 'origin', 'refs/tags/' + current):
            print('No unpublished stable version')
            return
        output(sha=original, release=current)
        return
    git('remote', 'add', 'upstream', GITHUB)
    git('fetch', '--no-tags', 'upstream', f'refs/tags/{tag}:refs/tags/{tag}')
    commit = git('rev-parse', tag + '^{commit}')
    git('merge-base', '--is-ancestor', VERSION['commit'], commit)
    # GitHub may deny a GITHUB_TOKEN push to the unmodified mirror if an
    # upstream workflow changed. The pinned ancestor stays in the merge commit.
    if sp.run(['git', 'push', 'origin', commit + ':refs/heads/upstream'], timeout=300).returncode:
        print('::warning::Mirror branch requires a maintainer with workflow permission')
    branch, number = integrate(commit, tag)
    candidate = git('rev-parse', 'HEAD')
    if git('ls-remote', '--heads', 'origin', 'refs/heads/' + branch):
        raise RuntimeError('An integration branch already exists. Review it before retrying.')
    git('push', 'origin', f'HEAD:refs/heads/{branch}')
    output(sha=candidate, release='v'+number, branch=branch)
    # Some organizations forbid Actions from opening PRs. Their staging branch
    # still goes through the same independent verification and promotion jobs.
    if sp.run(['gh', 'pr', 'create', '--base', 'main', '--head', branch, '--title',
               'Integrate Hermes ' + tag, '--body', 'Promotion follows successful Windows compatibility checks.'],
              timeout=60).returncode:
        print('::notice::Using the checked integration branch directly under organization policy.')


if __name__ == '__main__':
    main()
