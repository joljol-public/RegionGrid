"""Build and verify the standalone distribution without external dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json

root = Path(__file__).resolve().parent.parent
package = root
manifest = json.loads((package / 'package.json').read_text(encoding='utf-8'))
version = manifest['version']
dist = root / 'dist'
dist.mkdir(exist_ok=True)
archive = dist / f'regiongrid-{version}.zip'
files = {package / 'package.json'}
for entry in manifest['files']:
    source = (package / entry).resolve()
    assert source.is_relative_to(package.resolve()) and source.exists(), entry
    files.update(path for path in source.rglob('*') if path.is_file()) if source.is_dir() else files.add(source)
files = sorted(files)
def archive_name(file):
    """配布ファイルの絶対パスをZIP内のRegionGrid/相対名へ変換する。"""
    return 'RegionGrid/' + file.relative_to(package).as_posix()
with ZipFile(archive, 'w', ZIP_DEFLATED) as output:
    for file in files:
        output.write(file, archive_name(file))
with ZipFile(archive) as check:
    assert check.testzip() is None
    for file in files:
        assert check.read(archive_name(file)) == file.read_bytes()
    # Extract to an isolated directory in this workspace for distribution QA.
    target = root / '.test-artifacts' / 'regiongrid-package'
    target.mkdir(parents=True, exist_ok=True)
    for name in check.namelist():
        resolved = (target / name).resolve()
        assert resolved.is_relative_to(target.resolve()), name
    check.extractall(target)
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
(dist / f'{archive.name}.sha256').write_text(f'{digest}  {archive.name}\n', encoding='ascii')
print(f'{archive.name}: {len(files)} files, {archive.stat().st_size} bytes; ZIP contents verified.')
