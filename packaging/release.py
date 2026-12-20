"""Prepare release assets without models or local test reports."""
from pathlib import Path
import hashlib, json, shutil, sys

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
runtime = json.loads((root / 'src/runtime.json').read_bytes())
output = dist / 'github'
chunk = 128 * 1024 * 1024

def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def split_runtime():
    archive = dist / runtime['name']
    if archive.stat().st_size != runtime['bytes'] or digest(archive) != runtime['sha']:
        raise ValueError('Unexpected runtime. Check src/runtime.json.')
    output.mkdir(exist_ok=True)
    files = []
    with archive.open('rb') as f:
        while data := f.read(chunk):
            part = output / f"{archive.name}.{len(files)+1:03}"
            if not part.exists() or digest(part) != hashlib.sha256(data).hexdigest():
                part.write_bytes(data)
            files.append(part)
    return files

if __name__ == '__main__':
    files = split_runtime()
    if '--runtime-only' not in sys.argv:
        version = json.loads((root / 'src/version.json').read_bytes())['version']
        for name in (f'QF-Voice-Studio-{version}-Lite-x64.exe', 'astrbot_plugin_qf_voice.zip'):
            shutil.copyfile(dist / name, output / name)
            files.append(output / name)
        (output / 'SHA256SUMS.txt').write_text(''.join(f'{digest(p)}  {p.name}\n' for p in files), encoding='utf-8')
    print('Verified runtime, prepared', len(files), 'assets in', output)
