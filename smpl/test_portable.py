import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import brand
import portable as p
import publish


class PortableTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_upstream_and_smpl_are_separate(self):
        installed = 'v' + p.VERSION['version']
        cases = [
            (p.VERSION['upstream'], installed, [], 'current'),
            ('v999.0.0', installed, [], 'preparing'),
            ('v999.0.0', installed, [{'title': 'SMPL compatibility check for v999.0.0'}], 'blocked'),
            ('v999.0.0', 'v900.0.0', [], 'ready'),
        ]
        for engine, smpl, issues, state in cases:
            with patch.object(p, 'latest', side_effect=[engine, smpl]), patch.object(p, 'github', return_value=issues):
                result = p.check()
                self.assertEqual(result['smplState'], state)
                self.assertEqual(result['updateAvailable'], state == 'ready')

    def test_no_downgrades_or_prereleases(self):
        for tag in ('v0.0.0', 'v' + p.VERSION['version'], 'v2.0.0-rc.1', '../unstable', 'v1.0'):
            with self.assertRaises(ValueError):
                p.stage(tag)

    def test_offline_is_not_current(self):
        with patch.object(p, 'github', side_effect=TimeoutError), self.assertRaises(TimeoutError):
            p.check()

    def test_signature_fails_before_download(self):
        with patch.object(p, 'HERE', self.root), patch.object(p, 'fetch', return_value=b'{}'):
            (self.root / 'cosign.exe').write_bytes(b'wrong binary')
            with self.assertRaisesRegex(ValueError, 'integrity'):
                p.verify_manifest(self.root, 'v1.0.1')

    def test_verified_parts_and_tampering(self):
        name = 'SMPL-AI-Windows-x64.zip'
        content = b'valid'
        part = dict(name=name, size=5, sha256=hashlib.sha256(content).hexdigest())
        manifest = dict(**p.VERSION, platform='windows-x64', project=p.PROJECT, parts=[part])
        (self.root / p.MANIFEST).write_text(json.dumps(manifest), encoding='utf-8')
        tag = 'v' + p.VERSION['version']
        (self.root / name).write_bytes(content)
        publish.validate(self.root, tag, p.VERSION['upstream'])
        (self.root / name).write_bytes(b'other')
        with self.assertRaises(ValueError):
            publish.validate(self.root, tag, p.VERSION['upstream'])
        with patch.object(p, 'fetch', return_value='wrong hash'), self.assertRaisesRegex(ValueError, 'checksum'):
            p.download_archive(self.root, tag, [part])

    def test_package_identity_and_traversal(self):
        for attack in (None, '../outside', 'C:/x', 'SMPL AI/bad:stream'):
            archive = io.BytesIO()
            with zipfile.ZipFile(archive, 'w') as package:
                package.writestr('SMPL AI/SMPL AI.exe', 'placeholder')
                package.writestr('SMPL AI/resources/smpl/version.json', json.dumps(p.VERSION))
                if attack:
                    package.writestr(attack, 'invalid')
            if attack:
                with self.assertRaises(ValueError):
                    p.extract(archive, self.root, p.VERSION)
            else:
                p.extract(archive, self.root, p.VERSION)
                with self.assertRaises(ValueError):
                    p.extract(archive, self.root, dict(p.VERSION, version='0.0.0'))

    def test_identity_and_update_boundaries(self):
        identity = Path('apps/desktop/product-identity.cjs').read_text(encoding='utf-8')
        self.assertIn("display: 'SMPL AI'", identity)
        self.assertIn('com.smplworks.', identity)
        main = Path('apps/desktop/electron/main.ts').read_text(encoding='utf-8')
        self.assertIn('...portableUpdater(', main)
        self.assertIn('confirmPortableBoot', main)
        self.assertIn("process.env.HERMES_HOME = path.join(root, 'agent')", Path('apps/desktop/electron/entry.ts').read_text(encoding='utf-8'))
        self.assertEqual(p.IDENTITY, publish.IDENTITY)
        self.assertEqual(p.PROJECT, publish.REPO)
        self.assertEqual({f.name for f in Path('.github/workflows').glob('*.y*ml')}, {'smpl.yml'})

    def test_brand_rules_keep_identifiers(self):
        source = "const messageHermes = 'Welcome to Hermes Agent'"
        expected = "const messageHermes = 'Welcome to SMPL AI'"
        self.assertEqual(brand.branded('apps/desktop/src/i18n/en.ts', source), expected)
        self.assertEqual(brand.branded('apps/desktop/src/i18n/en.ts', expected), expected)


if __name__ == '__main__':
    unittest.main()
