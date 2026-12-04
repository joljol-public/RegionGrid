"""Regression tests for the public ZIP; run with Python's standard unittest."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile


class DistributionTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='regiongrid-package-')
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        (self.root / 'scripts').mkdir()
        source = Path(__file__).resolve().parents[1] / 'scripts' / 'package-regiongrid.py'
        shutil.copyfile(source, self.root / 'scripts' / source.name)
        self.write('package.json', json.dumps({'version': '1.0.0', 'files': ['docs', 'src']}))
        self.write('src/regiongrid.js', '/* public code */\n')
        self.write('docs/installation.md', '# Installation\n')
        for name in ['regiongrid.js', 'regiongrid.mjs', 'regiongrid.css', 'LICENSE']:
            self.write(name, f'public {name}\n')

    def write(self, name, content):
        target = self.root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding='utf-8')

    def package(self):
        return subprocess.run(
            [sys.executable, str(self.root / 'scripts' / 'package-regiongrid.py')],
            cwd=self.root, capture_output=True, text=True, timeout=15,
        )

    def test_recursive_entries_exclude_local_files_and_verify_checksum(self):
        excluded = [
            'docs/.env', 'src/.env.production', 'src/.aws/credentials',
            'src/.npmrc', 'src/private.pem', 'src/private.key',
            'src/__pycache__/cached.pyc', 'src/node_modules/local.js',
            'docs/build.log', 'docs/old.zip',
        ]
        for name in excluded:
            self.write(name, 'AUDIT_MARKER=not-a-secret\n')
        self.write('docs/.env.example', 'EXAMPLE_VALUE=\n')
        result = self.package()
        self.assertEqual(result.returncode, 0, result.stderr)
        archive = self.root / 'dist' / 'regiongrid-1.0.0.zip'
        with ZipFile(archive) as zipped:
            self.assertEqual(set(zipped.namelist()), {
                'RegionGrid/package.json', 'RegionGrid/src/regiongrid.js',
                'RegionGrid/docs/installation.md', 'RegionGrid/docs/.env.example',
            })
        checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
        self.assertEqual((archive.with_suffix('.zip.sha256')).read_text().strip(),
                         f'{checksum}  {archive.name}')
        # A second run must replace stale extraction files and reproduce the ZIP.
        self.write('.test-artifacts/regiongrid-package/stale.txt', 'stale')
        result = self.package()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(hashlib.sha256(archive.read_bytes()).hexdigest(), checksum)
        self.assertFalse((self.root / '.test-artifacts/regiongrid-package/stale.txt').exists())

    def test_invalid_version_and_missing_entry_fail(self):
        for manifest in [
            {'version': '../escape', 'files': ['src']},
            {'version': '1.0.0', 'files': ['missing']},
        ]:
            self.write('package.json', json.dumps(manifest))
            self.assertNotEqual(self.package().returncode, 0)

    def test_installation_zip_contains_only_runtime_files_with_original_contents(self):
        result = self.package()
        self.assertEqual(result.returncode, 0, result.stderr)
        archive = self.root / 'downloads' / 'regiongrid-1.0.0.zip'
        names = ['regiongrid.js', 'regiongrid.mjs', 'regiongrid.css', 'LICENSE']
        with ZipFile(archive) as zipped:
            self.assertEqual(set(zipped.namelist()), {f'regiongrid/{name}' for name in names})
            for name in names:
                self.assertEqual(zipped.read(f'regiongrid/{name}'), (self.root / name).read_bytes())
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        self.assertEqual(archive.with_suffix('.zip.sha256').read_text().strip(), f'{digest}  {archive.name}')
        result = self.package()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(hashlib.sha256(archive.read_bytes()).hexdigest(), digest)


class PublicManifestTests(unittest.TestCase):
    def test_checked_in_installation_zip_matches_current_library_and_styles(self):
        root = Path(__file__).resolve().parents[1]
        version = json.loads((root / 'package.json').read_text(encoding='utf-8'))['version']
        archive = root / 'downloads' / f'regiongrid-{version}.zip'
        names = ['regiongrid.js', 'regiongrid.mjs', 'regiongrid.css', 'LICENSE']
        with ZipFile(archive) as zipped:
            self.assertIsNone(zipped.testzip())
            self.assertEqual(set(zipped.namelist()), {f'regiongrid/{name}' for name in names})
            for name in names:
                self.assertEqual(zipped.read(f'regiongrid/{name}'), (root / name).read_bytes(),
                                 f'{name} is stale in downloads; run npm run package')
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        self.assertEqual(archive.with_suffix('.zip.sha256').read_text().strip(), f'{digest}  {archive.name}')

    def test_manifest_only_lists_existing_files_and_includes_installation_guide(self):
        root = Path(__file__).resolve().parents[1]
        manifest = json.loads((root / 'package.json').read_text(encoding='utf-8'))
        self.assertIn('docs/installation.md', manifest['files'])
        self.assertIn('src/regiongrid.js', manifest['files'])
        for entry in manifest['files']:
            with self.subTest(entry=entry):
                target = root / entry
                self.assertTrue(target.is_file(), 'List exact public files rather than recursive directories')
                self.assertTrue(target.resolve().is_relative_to(root.resolve()))


if __name__ == '__main__':
    unittest.main()
