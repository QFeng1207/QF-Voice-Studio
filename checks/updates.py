"""Run with build/Studio/py/python.exe. Use synthetic release responses and a temporary profile."""
import hashlib, io, json, logging, tempfile, time, threading, urllib.request, zipfile
from pathlib import Path
import assets, studio

original = urllib.request.urlopen
release = {}
files = {}
requests = []

def asset(name, data, version='0.1.2'):
    files[name] = data
    return dict(id=len(files), name=name, size=len(data), state='uploaded',
                digest='sha256:'+hashlib.sha256(data).hexdigest(),
                browser_download_url=f'https://github.com/{assets.REPO}/releases/download/v{version}/{name}')

def respond(request, **kwargs):
    requests.append(request)
    url = request.full_url
    assert url.startswith(('https://api.github.com/repos/'+assets.REPO+'/', 'https://github.com/'+assets.REPO+'/'))
    if url.endswith('latest') or '/tags/' in url:
        return io.BytesIO(json.dumps(release).encode())
    name = url.split('/')[-1]
    data = files[name]
    start = int(request.get_header('Range', 'bytes=0-')[6:-1])
    response = io.BytesIO(data[start:])
    response.status = 206 if start else 200
    response.headers = {'Content-Range': f'bytes {start}-{len(data)-1}/{len(data)}'}
    response.geturl = lambda: url
    return response

def wait(s):
    deadline=time.monotonic()+10
    while s.updater.info['busy']:
        assert time.monotonic()<deadline
        time.sleep(.02)
    return s.update_status()

def rejected(fn):
    try: fn()
    except ValueError: return
    raise AssertionError('Expected rejection')

def exercise(root):
    cfg=root/'settings.json'
    studio.write(cfg,dict(boot='manual',updates='manual',setup=True,root=str(root)))
    version=assets.VERSION.rsplit('.',1)[0]+'.'+str(int(assets.VERSION.split('.')[-1])+1)
    if assets.BUILD.get('prerelease'):
        release.update(tag_name='v'+assets.VERSION,assets=[asset('QF-Voice-Studio-'+assets.VERSION+'-Lite-x64.exe',b'stable',assets.VERSION)])
        assert assets.latest()['new']
        requests.clear()
        print('PASS stable release supersedes the matching preview')
    name=f'QF-Voice-Studio-{version}-Lite-x64.exe'
    data=b'test fixture, never execute'*100
    item=asset(name,data,version)
    release.update(tag_name='v'+version,assets=[item])
    s=studio.Studio(cfg,check_updates=True)
    try:
        assert not requests
        s.call('settings',dict(opts=dict(updates='check')))
        s.call('releases',dict(check=True))
        assert wait(s)['new'] and not s.release.get('ready') and len(requests)==1
        assert not s.opts['githubAuth'] and not requests[0].has_header('Authorization')
        print('PASS manual mode and check-only mode')
        target=s.paths['cache']/name
        target.with_name(name+'.qf.part').write_bytes(data[:11])
        s.call('update',{})
        assert wait(s)['ready'] and requests[-1].get_header('Range')=='bytes=11-'
        assert s.call('installUpdate',{'path':'untrusted.exe'})['path']==str(target)
        s.running=1
        rejected(lambda:s.call('installUpdate',{}))
        s.running=None
        target.write_bytes(b'!'*len(data))
        rejected(lambda:s.call('installUpdate',{}))
        assert not s.update_status()['ready']
        print('PASS resume, idle-only install, caller path ignored and modified download rejected')
        s.call('settings',dict(opts=dict(updates='download')))
        s.call('releases',dict(check=True))
        assert wait(s)['ready'] and target.read_bytes()==data
        print('PASS automatic download and SHA-256 validation')
        for change in (dict(digest=None),dict(browser_download_url='https://example.org/'+name),dict(state='starter')):
            release['assets']=[dict(item,**change)]
            assert 'asset' not in assets.latest()
        for change in (dict(prerelease=True),dict(draft=True),dict(tag_name='v1.2/dev')):
            release.update(change)
            rejected(assets.latest)
            release.clear()
            release.update(tag_name='v'+version,assets=[item])
        release.update(tag_name='v0.0.1',assets=[])
        assert not assets.latest()['new']
        print('PASS draft, prerelease, malformed version, incomplete asset, foreign URL and downgrade guards')
        partial=threading.Event()
        partial.set()
        try:assets.getfile(root/'paused',s.release['asset'],lambda *a:None,partial)
        except InterruptedError:pass
        else:raise AssertionError('Pause was ignored')
        assert not (root/'paused').exists()
        print('PASS pause before transfer')
        archive=io.BytesIO()
        with zipfile.ZipFile(archive,'w') as z:
            z.writestr('python_embeded/python.exe',b'fixture')
            z.writestr('ComfyUI/main.py',b'fixture')
        raw=archive.getvalue()
        rt=assets.RUNTIME=dict(bytes=len(raw),name='QF-Runtime-win64.zip',sha=hashlib.sha256(raw).hexdigest(),release='0.1.1')
        parts=[asset(rt['name']+f'.{i:03}',part,rt['release']) for i,part in enumerate((raw[:50],raw[50:]),1)]
        release.update(tag_name='v'+rt['release'],assets=parts[:1])
        rejected(lambda:assets.latest(current=True))
        release.update(assets=parts[::-1])
        joined=root/(rt['name']+'.'+rt['sha'][:12]+'.joining')
        joined.write_bytes(raw[:50]+b'garbage')
        requests.clear()
        assets.APP=root
        t=assets.Transfer()
        t.runtime('github',root)
        assert requests[0].full_url.endswith('/tags/v'+rt['release'])
        assert len(requests)==2 and requests[-1].full_url.endswith('.002')
        assert (root/rt['name']).read_bytes()==raw and (root/'engine/ComfyUI/main.py').is_file()
        assert not list(root.glob('engine.pending-*'))
        print('PASS incomplete parts rejected, verified portion reused, archive joined, verified and installed')
    finally:
        s.close()
        logging.shutdown()

try:
    urllib.request.urlopen=respond
    with tempfile.TemporaryDirectory(dir=Path.cwd()/'build') as tmp:
        exercise(Path(tmp))
finally:
    urllib.request.urlopen=original
