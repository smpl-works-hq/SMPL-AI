"""Repeatable product-copy rules. Leave command IDs, imports, services and URLs intact."""
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
LABEL = re.compile(r'(?<![\w./@-])Hermes(?: Agent| Desktop)?(?![\w/-]| Cloud| Portal| API| [0-9]| Engine| engine| [Mm]odel| [Pp]rotocol| [Ss]kill[s]? [Hh]ub)')
FRONTENDS = ('apps/desktop/src/', 'apps/desktop/electron/', 'web/src/', 'ui-tui/src/')
SOUL = {'SOUL.md', 'docker/SOUL.md', 'hermes_cli/default_soul.py', 'agent/prompt_builder.py'}


def branded(name, text):
    if name in SOUL:
        return (text.replace('You are Hermes Agent, built by Nous Research.', 'You are SMPL AI, built by SMPL Works on Hermes Agent.')
                .replace('For help with Hermes Agent itself', 'For help with SMPL AI itself'))
    if name in ('hermes_cli/banner.py', 'hermes_cli/_parser.py', 'hermes_cli/skin_engine.py'):
        return text.replace('Hermes Agent v', 'SMPL AI v').replace('Hermes Agent - AI assistant', 'SMPL AI - AI assistant').replace('prog="hermes"', 'prog="smpl-ai"')
    if name in ('apps/desktop/index.html', 'web/index.html'):
        return LABEL.sub('SMPL AI', text)
    if name.startswith('apps/docs/content/') and '/user-guide/' in name and name.endswith(('.md', '.mdx')):
        # Preserve examples, links, compatibility paths, notices, and third-party names.
        text = re.sub(r'(?m)^((?:title|description): .*|#{1,4} .+)$',
                      lambda m: LABEL.sub('SMPL AI', m[0]) if not any(t in m[0] for t in ('http', 'license', 'OAuth', 'Nous Research', '#!')) else m[0], text)
        return text
    if not name.startswith(FRONTENDS) or not name.endswith(('.ts', '.tsx', '.js', '.jsx')):
        return text
    if any(t in name for t in ('.test.', '.spec.', '.fixture.', '/test/', '/tests/', '/__tests__/', '/generated/', 'smpl-update')):
        return text
    if '/i18n/' in name or name.endswith(('.tsx', '.jsx', '-copy.ts')):
        # Apply to display copy only, never URL routes or bare identifiers.
        def display(line):
            if line.lstrip().startswith(('import ', 'export type ', 'type ', '//', '*', '/*')): return line
            if 'Hermes' not in line or 'Nous Research' in line: return line
            return LABEL.sub('SMPL AI', line) if any(x in line for x in ('"', "'", chr(96), '>Hermes')) else line
        return ''.join(display(x) for x in text.splitlines(keepends=True))
    return (text.replace("'Hermes Desktop'", "'SMPL AI'").replace("'Hermes Agent'", "'SMPL AI'")
            .replace("'Hermes'", "'SMPL AI'").replace('Hermes Desktop is', 'SMPL AI is')
            .replace('Hermes backend', 'SMPL AI backend').replace('About Hermes Desktop', 'About SMPL AI')
            .replace('Welcome to Hermes', 'Welcome to SMPL AI').replace('Quit Hermes', 'Quit SMPL AI')
            .replace('Hermes is already running', 'SMPL AI is already running'))


def refresh():
    count = 0
    matches = subprocess.run(['git', 'grep', '-l', '-I', '-z', 'Hermes', '--', *FRONTENDS, *SOUL, 'apps/docs/content',
                                      'apps/desktop/index.html', 'web/index.html', 'hermes_cli/banner.py',
                                      'hermes_cli/skin_engine.py', 'hermes_cli/_parser.py'], cwd=ROOT,
                             stdout=subprocess.PIPE, timeout=180)
    if matches.returncode not in (0, 1):  # grep returns 1 for an already fully branded tree.
        matches.check_returncode()
    for name in matches.stdout.decode().split('\0'):
        if not name.endswith(('.md', '.mdx', '.ts', '.tsx', '.js', '.jsx', '.html', '.py')):
            continue
        path = ROOT / name
        raw = path.read_bytes()
        if b'Hermes' not in raw:
            continue
        result = branded(name, raw.decode()).encode()
        if raw != result:
            path.write_bytes(result)
            count += 1
    print(f'Updated {count} product copy files')


if __name__ == '__main__':
    refresh()
