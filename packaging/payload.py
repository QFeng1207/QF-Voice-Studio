"""Assemble only application files. Never include tests, user profiles, data or weights."""
import sys,zipfile,shutil,hashlib,json,os
from pathlib import Path
root=Path(__file__).resolve().parents[1]
build=root/'build'
app=build/'Studio'
dist=root/'dist'
version=json.loads((root/'src/version.json').read_bytes())['version']
plugin='astrbot_plugin_qf_voice'
archive_name=plugin+'.zip'
def package_plugin():
    dist.mkdir(exist_ok=True)
    app.mkdir(parents=True,exist_ok=True)
    source=root/'integrations'/plugin
    paths=[source/f for f in ('main.py','metadata.yaml','README.md')]+[root/'src/qf_link.py']
    dst=dist/archive_name
    with zipfile.ZipFile(dst,'w',zipfile.ZIP_DEFLATED) as z:
        for p in paths:z.write(p,plugin+'/'+p.name)
    with zipfile.ZipFile(dst) as z:
        for p in paths:assert z.read(plugin+'/'+p.name)==p.read_bytes()
    shutil.copyfile(dst,app/archive_name)
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def payload():
    names=[]
    with zipfile.ZipFile(build/'client.zip','w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
        files=list(app.glob('*.*'))
        for k in ('py','ffmpeg','ui','templates','defaults','image_nodes'):
            files+=list((app/k).rglob('*'))
        for p in sorted(files):
            n=p.relative_to(app).as_posix()
            if n=='QF Voice Studio.exe' or not p.is_file() or '__pycache__' in n or n=='Splitter-LICENSE' and p.stat().st_size==0:continue
            if '/' not in n and n!=archive_name and p.suffix.lower() not in {'.py','.dll','.json','.txt','.exe','.ico'}:continue
            if p.name.lower() in ('community-accounts.json','settings.json','image-settings.json','image-prompts.json') or p.suffix.lower()=='.dpapi':
                raise ValueError('Private profile data in build: '+n)
            if p.suffix.lower()=='.wav':raise ValueError('Unexpected recording: '+n)
            assert p.suffix.lower() not in ('.safetensors','.gguf','.mp3','.flac','.db','.sqlite','.pt','.pth')
            if n.startswith('ffmpeg/') and not n.startswith('ffmpeg/bin/') and p.suffix not in ('.txt','.md'):continue
            names.append(n)
            z.write(p,n)
        assert all(n in names for n in ['QF STUDIO.exe','studio.py','assets.py','py/python.exe','engine.py','ffmpeg/bin/ffmpeg.exe','Uninstall.exe','speech_api.py','qf_link.py',archive_name])
        assert all(n in names for n in ['community.py','community.json','ui/community.js','ui/community.css'])
        assert all('image_nodes/comfyui-inpaint-cropandstitch/'+n in names for n in ['__init__.py','inpaint_cropandstitch.py','LICENSE','js/showcontrol.js'])
        assert all(n in names for n in ['image_editor.py','image_workflow.py','image_workflow.json','vision.py','vision.json','ui/images.js','ui/images.css','ui/mask.js','ui/preferences.js','ui/preferences.css','ui/models.js','ui/models.css','py/Lib/site-packages/PIL/Image.py'])
        config=json.loads((app/'community.json').read_bytes())
        if set(config)!={'url','publishable'} or not config['publishable'].startswith('sb_publishable_'):
            raise ValueError('Only a publishable community key can be packaged')
        z.writestr('qf-install.json',json.dumps({'name':'QF STUDIO','version':version,'files':names}))
    print('client',len(names),(build/'client.zip').stat().st_size)
def full():
    rt=json.loads((app/'runtime.json').read_bytes())
    archive=dist/rt['name']
    assert digest(archive)==rt['sha']
    with (dist/f'QF-Voice-Studio-{version}-Full-x64.exe').open('wb') as out:
        for p in (build/'FullStub.exe',archive):
            with p.open('rb') as f:shutil.copyfileobj(f,out,2**22)
    with (dist/'SHA256SUMS.txt').open('w',encoding='utf8') as h:
        for p in sorted(dist.glob(f'QF-Voice-Studio-{version}-*-x64.exe'))+[archive,dist/archive_name]:
            print(p.name,p.stat().st_size)
            print(digest(p),p.name,file=h)
if __name__=='__main__':(full if 'full' in sys.argv else package_plugin if 'plugin' in sys.argv else payload)()

