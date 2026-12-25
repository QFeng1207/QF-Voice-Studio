"""Create a source and verification archive without model or profile directories."""
from pathlib import Path
import json,zipfile
root=Path(__file__).resolve().parents[1]
version=json.loads((root/'src/version.json').read_bytes())['version']
out=root/f'dist/QF-Voice-Studio-{version}-Sources.zip'
out.parent.mkdir(exist_ok=True)
paths={root/n for n in ('.gitignore','README.md','README.zh-CN.md','docs/assets/letter.wav')}
paths.update((root/'docs/assets').glob('*.png'))
for name in ('README.local.md','验收记录.md','PROGRESS.md','vendor/webview.zip','dist/SHA256SUMS.txt'):
    if (root/name).is_file():paths.add(root/name)
for folder,extensions in {
    'src':'.py .cs .png .ico .json',
    'src/ui':'.html .js .css .png .txt',
    'packaging':'.ps1 .py .cs',
    'integrations/astrbot_plugin_qf_voice':'.py .yaml .md',
    'integrations/community':'.ts .sql .md .html .py',
    'checks/service':'.txt .log .png .wav',
    'checks/workstation':'.txt .log .png .wav',
    'checks':'.py .ps1 .cs .js .png .mp4 .log .txt',
    'checks/verified':'.txt .log .png .wav',
    'checks/revision':'.txt .log .png .wav',
    'checks/picker':'.txt .log .png .wav'
}.items():
    if (root/folder).is_dir():
        paths.update(p for p in (root/folder).iterdir() if p.is_file() and p.suffix.lower() in extensions.split() and p.stat().st_size)
nodes=root/'src/image_nodes/comfyui-inpaint-cropandstitch'
paths.update(nodes/n for n in ('__init__.py','inpaint_cropandstitch.py','LICENSE','pyproject.toml','js/showcontrol.js'))
if any(p.name.lower() in ('settings.json','community-accounts.json','image-settings.json','image-prompts.json') for p in paths):
    raise ValueError('Private profile data in source tree')
temp=out.with_suffix('.tmp')
with zipfile.ZipFile(temp,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
    for path in sorted(paths):
        z.write(path,path.relative_to(root).as_posix())
with zipfile.ZipFile(temp) as z:
    assert z.testzip() is None
    for path in paths:
        assert z.read(path.relative_to(root).as_posix())==path.read_bytes(),path
    print('PASS',len(paths),'source, build and QA files checked byte-for-byte')
temp.replace(out)
