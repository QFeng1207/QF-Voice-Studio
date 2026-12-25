"""Build an independent, weight-free runtime from the verified local snapshot."""
import csv, json, shutil, sys, zipfile, hashlib, os
from pathlib import Path
root=Path(__file__).resolve().parents[1]
base=root.parent/'breezetts2'
app=root/'build'/'Studio'
app.mkdir(parents=True,exist_ok=True)
engine=app/'engine'
src=base/'source'/'app'/'ComfyUI_windows'/'ComfyUI'
def copytree(a,b):
    shutil.copytree(a,b,dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__','*.pyc','.git','*.safetensors'))
def digest(p):
    with p.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()
def manifest():
    res={}
    for f in ('resources','source'):
        with (base/'analysis'/f'{f}.csv').open(encoding='utf-8-sig') as h:
            for path,size,sha,*_ in list(csv.reader(h))[1:]:
                if '/ComfyUI/models/' not in path:continue
                rel=path.split('/ComfyUI/models/')[1]
                if rel.startswith('breezetts2/'):
                    item=rel.split('/',2)[-1]
                    group='int8' if 'int8-hybrid.' in item else 'bf16' if '-bf16.' in item else 'shared'
                    repo='drbaph/Breeze-TTS-2-comfyui'
                elif rel.startswith('asr/'):
                    item=Path(rel).name
                    group='asr'
                    repo='PedroMarinhoDev/Qwen3-ASR-ComfyUI'
                else: continue
                res[rel]=dict(group=group,bytes=int(size),sha=sha,url=f'https://huggingface.co/{repo}/resolve/main/{item}')
    assert len(res)==12,res.keys()
    (root/'src/models.json').write_text(json.dumps(res,indent=2),encoding='utf-8')
def webview():
    z=root/'vendor/webview.zip'
    if not z.is_file() or digest(z)!='911a472128c82ac8baa0c486c23342cc9dd6e7dc50d754e676726642ca065c60':
        raise ValueError('Expected the pinned WebView2 SDK at vendor/webview.zip. See README.md.')
    with zipfile.ZipFile(z) as a:
        for f in ('lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt'):
            (app/('WebView2-LICENSE.txt' if f=='LICENSE.txt' else Path(f).name)).write_bytes(a.read(f))
def stage():
    manifest()
    webview()
    copytree(src/'user/default/workflows',app/'templates')
    shutil.copyfile(src/'custom_nodes/comfyui-yzytalk/nodes/text/node_local_tts_splitter.py',app/'splitter.py')
    shutil.copyfile(src/'custom_nodes/comfyui-yzytalk/LICENSE',app/'Splitter-LICENSE')
    copytree(src/'models/breezetts2',app/'defaults/breezetts2')
    shutil.copytree(src,engine/'ComfyUI',dirs_exist_ok=True,ignore=shutil.ignore_patterns('user','__pycache__','*.pyc','.git','*.safetensors','breezetts2'))
    archive=base/'original/runtime.zip'
    assert digest(archive)=='aa55a88a7da999d3aacb4264d2fb296e63b593828c398f4687f9be090fb8727f'
    py='app/ComfyUI_windows/python_embeded/'
    with zipfile.ZipFile(archive) as a:
        for n in a.namelist():
            if n.startswith('app/third/ffmpeg/'):
                targets=[app/n.removeprefix('app/third/')]
            elif n.startswith('app/third/rubberband/'):
                targets=[engine/n.removeprefix('app/third/')]
            elif n.startswith(py):
                r=n[len(py):]
                targets=[engine/'python_embeded'/r]
                if '/' not in r or r.startswith(('Lib/site-packages/numpy','Lib/site-packages/psutil','Lib/site-packages/PIL/','Lib/site-packages/pillow-','Lib/site-packages/pillow.libs/')):
                    targets.append(app/'py'/r)
            else: continue
            for t in targets:
                t.parent.mkdir(exist_ok=True,parents=True)
                with a.open(n) as h,t.open('wb') as f:shutil.copyfileobj(h,f,2**20)
    (app/'py'/'python313._pth').write_text('python313.zip\n.\n..\nLib/site-packages\n',encoding='ascii')
    print('runtime ready',flush=True)
def bundle():
    out=root/'dist/QF-Runtime-win64.zip'
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
        for f in sorted(engine.rglob('*')):
            rel=f.relative_to(engine).as_posix()
            if not f.is_file() or '__pycache__' in rel or rel.startswith(('ComfyUI/temp/','ComfyUI/input/','ComfyUI/output/','ComfyUI/user/')):continue
            assert f.suffix.lower() not in {'.safetensors','.ckpt','.gguf'}
            z.write(f,rel)
    info={'bytes':out.stat().st_size,'sha':digest(out),'name':out.name}
    (root/'src/runtime.json').write_text(json.dumps(info),encoding='utf-8')
    print(info)
if __name__=='__main__':
    if sys.argv[1:]==['webview']:
        webview()
    else:
        if 'bundle' not in sys.argv:stage()
        if 'stage' not in sys.argv:bundle()
