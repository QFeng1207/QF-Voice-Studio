"""Create a checked offline GPU test fixture. Never modify the model source."""
from pathlib import Path
import sys,json,hashlib,shutil
root=Path(__file__).resolve().parents[1]
origin=Path(json.loads((root.parent/'breezetts2/analysis/baseline.json').read_bytes())['root'])
source=Path(sys.argv[1]) if len(sys.argv)>1 else origin/'app/ComfyUI_windows/ComfyUI/models'
base=root/'checks/GPU/models'
for name,meta in json.loads((root/'src/models.json').read_bytes()).items():
    dest=base/name
    if not dest.is_file():
        dest.parent.mkdir(exist_ok=True,parents=True)
        with (source/name).open('rb') as r,dest.open('xb') as w:shutil.copyfileobj(r,w,2**22)
    with dest.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=meta['sha']:raise ValueError(name)
    print('PASS',name)

