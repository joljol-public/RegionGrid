"""Build and verify the standalone distribution without external dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib
import json
import re
import shutil

root = Path(__file__).resolve().parent.parent
package = root


def is_public_file(file):
    """Keep local settings, credentials and caches out of recursive entries."""
    relative = file.relative_to(package)
    if any((part.startswith('.') and part != '.env.example') or part in {
        '__pycache__', 'node_modules', 'dist', 'coverage'
    } for part in relative.parts):
        return False
    if relative.parts[0] == 'downloads' and file.suffix.lower() == '.zip':
        return True
    return file.suffix.lower() not in {'.pyc', '.pyo', '.log', '.pem', '.key', '.tgz', '.zip'}


manifest = json.loads((package / 'package.json').read_text(encoding='utf-8'))
version = manifest['version']
if not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?', version):
    raise ValueError('Invalid distribution version')
dist = root / 'dist'
dist.mkdir(exist_ok=True)
# Commit this small archive so GitHub visitors can download just the library.
runtime_names = ('regiongrid.js', 'regiongrid.mjs', 'regiongrid.css', 'LICENSE')
downloads = root / 'downloads'
downloads.mkdir(exist_ok=True)
runtime_archive = downloads / f'regiongrid-{version}.zip'
with ZipFile(runtime_archive, 'w', ZIP_DEFLATED) as output:
    for name in runtime_names:
        info = ZipInfo(f'regiongrid/{name}', date_time=(1980, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        info.compress_type = ZIP_DEFLATED
        output.writestr(info, (root / name).read_bytes())
with ZipFile(runtime_archive) as check:
    if check.testzip() is not None or set(check.namelist()) != {f'regiongrid/{name}' for name in runtime_names}:
        raise RuntimeError('Installation ZIP verification failed')
    for name in runtime_names:
        if check.read(f'regiongrid/{name}') != (root / name).read_bytes():
            raise RuntimeError(f'Installation ZIP content mismatch: {name}')
runtime_digest = hashlib.sha256(runtime_archive.read_bytes()).hexdigest()
(downloads / f'{runtime_archive.name}.sha256').write_text(
    f'{runtime_digest}  {runtime_archive.name}\n', encoding='ascii')
print(f'downloads/{runtime_archive.name}: {len(runtime_names)} runtime files; ZIP contents verified.')

archive = dist / f'regiongrid-{version}.zip'
files = {package / 'package.json'}
for entry in manifest['files']:
    source = (package / entry).resolve()
    if not source.is_relative_to(package.resolve()) or not source.exists():
        raise ValueError(f'Invalid distribution entry: {entry}')
    candidates = source.rglob('*') if source.is_dir() else [source]
    for file in candidates:
        if not file.is_file() or not is_public_file(file):
            continue
        if not file.resolve().is_relative_to(package.resolve()):
            raise ValueError(f'Distribution file escapes the project: {file}')
        files.add(file)
files = sorted(files, key=lambda file: file.relative_to(package).as_posix())
def archive_name(file):
    """配布ファイルの絶対パスをZIP内のRegionGrid/相対名へ変換する。"""
    return 'RegionGrid/' + file.relative_to(package).as_posix()
with ZipFile(archive, 'w', ZIP_DEFLATED) as output:
    for file in files:
        # Fixed metadata makes the archive independent of checkout timestamps.
        info = ZipInfo(archive_name(file), date_time=(1980, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        info.compress_type = ZIP_DEFLATED
        output.writestr(info, file.read_bytes())
with ZipFile(archive) as check:
    if check.testzip() is not None:
        raise RuntimeError('ZIP integrity verification failed')
    for file in files:
        if check.read(archive_name(file)) != file.read_bytes():
            raise RuntimeError(f'ZIP content mismatch: {file}')
    # Extract to an isolated directory in this workspace for distribution QA.
    target = root / '.test-artifacts' / 'regiongrid-package'
    if target.is_symlink() or target.resolve() != root.resolve() / '.test-artifacts' / 'regiongrid-package':
        raise ValueError('Unsafe distribution verification directory')
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True, exist_ok=True)
    for name in check.namelist():
        resolved = (target / name).resolve()
        if not resolved.is_relative_to(target.resolve()):
            raise ValueError(f'Unsafe ZIP path: {name}')
    check.extractall(target)
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
(dist / f'{archive.name}.sha256').write_text(f'{digest}  {archive.name}\n', encoding='ascii')
print(f'{archive.name}: {len(files)} files, {archive.stat().st_size} bytes; ZIP contents verified.')
