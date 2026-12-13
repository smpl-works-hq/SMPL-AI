"""Rehearse synchronization against local commits with no network or credentials."""
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import brand
import sync
from portable import version, VERSION


class IntegrationTest(unittest.TestCase):
    def test_upstream_label_changes_and_workflow_conflicts(self):
        git = sync.git
        start = Path.cwd()
        with tempfile.TemporaryDirectory() as repo:
            try:
                os.chdir(repo)
                git('init', '-q', '-b', 'engine')
                git('config', 'user.name', 'Local test')
                git('config', 'user.email', 'local@example.invalid')
                git('config', 'core.autocrlf', 'false')
                git('config', 'commit.gpgsign', 'false')
                workflow = Path('.github/workflows/test.yml')
                ui = Path('apps/desktop/src/i18n/en.ts')
                for path in (workflow, ui):
                    path.parent.mkdir(parents=True, exist_ok=True)
                workflow.write_bytes(b'old upstream')
                ui.write_bytes(b"const title = 'Welcome to Hermes'\n")
                git('add', '.')
                git('commit', '-qm', 'original')
                git('switch', '-q', '-c', 'main')
                Path('smpl').mkdir()
                Path('smpl/version.json').write_bytes(b'{}')
                workflow.write_bytes(b'own controller')
                ui.write_bytes(b"const title = 'Welcome to SMPL AI'\n")
                git('add', '.')
                git('commit', '-qm', 'local changes')
                git('switch', '-q', 'engine')
                workflow.write_bytes(b'new upstream workflow')
                ui.write_bytes(b"const title = 'New Hermes release'\n")
                Path('feature.txt').write_bytes(b'new feature')
                git('add', '.')
                git('commit', '-qm', 'new release')
                upstream = git('rev-parse', 'HEAD')
                git('switch', '-q', 'main')
                with patch.object(brand, 'ROOT', Path(repo)):
                    branch, number = sync.integrate(upstream, 'v1.0.4')
                self.assertEqual(workflow.read_bytes(), b'own controller')
                self.assertEqual(ui.read_bytes(), b"const title = 'New SMPL AI release'\n")
                self.assertTrue(Path('feature.txt').exists())
                self.assertEqual(git('rev-parse', 'HEAD^2'), upstream)
                self.assertEqual(branch, 'sync/hermes-v1.0.4')
                major, minor, patch_number = version(VERSION['version'])
                self.assertEqual(number, f'{major}.{minor}.{patch_number + 1}')
            finally:
                os.chdir(start)
