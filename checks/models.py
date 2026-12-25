"""Exercise the real settings and download commands with tiny, offline model files."""
import hashlib, io, logging, tempfile, time
from pathlib import Path
from unittest.mock import patch
import assets, studio

content={k:k.encode()*1024 for k in ('shared','bf16','asr')}
content['int8']=b'x'*(2**20+1234)
manifest={k+'.bin':dict(group=k,url='https://models.invalid/'+k,bytes=len(data),
                        sha=hashlib.sha256(data).hexdigest()) for k,data in content.items()}
requests=[]

def mock_download(request,**kwargs):
    name=request.full_url.split('/')[-1]
    data=content[name]
    offset=int(request.get_header('Range','bytes=0-')[6:-1])
    requests.append((name,offset))
    response=io.BytesIO(data[offset:])
    response.status=206 if offset else 200
    response.headers={'Content-Range':f'bytes {offset}-{len(data)-1}/{len(data)}'}
    response.geturl=lambda:request.full_url
    return response

def wait(s):
    end=time.monotonic()+10
    while s.transfer.info['busy']:
        assert time.monotonic()<end
        time.sleep(.01)
    assert s.transfer.info['state']!='failed',s.transfer.info
    return s.transfer.info

def reject(fn):
    try:fn()
    except ValueError:return
    raise AssertionError('invalid selection accepted')

with tempfile.TemporaryDirectory(dir='build') as tmp,patch.object(assets,'MANIFEST',manifest),\
        patch('urllib.request.urlopen',mock_download):
    root=Path(tmp).resolve()
    profile=root/'settings.json'
    studio.write(profile,dict(setup=True,root=str(root/'data'),boot='manual',updates='manual'))
    s=studio.Studio(profile)
    try:
        path=s.paths['models']
        assert path==root/'data/models'
        for groups in ([],['bogus'],'bf16',['asr',None]):
            reject(lambda:s.call('models',dict(groups=groups,repair=True)))
        reject(lambda:s.call('models',dict(groups=['asr'],repair='false')))
        reject(lambda:s.call('settings',dict(opts=dict(defaults=dict(model='unknown')))))
        s.call('settings',dict(opts=dict(defaults=dict(model='bf16',speed=1.3),autoASR=False)))
        assert not requests and not any(path.iterdir())
        print('PASS invalid selections rejected and saving defaults starts no download')
        s.call('models',dict(groups=['asr'],repair=True))
        assert wait(s)['state']=='done' and requests==[('asr',0)] and not s.opts['autoASR']
        print('PASS standalone ASR without voice weights or automatic transcription')
        progress=s.transfer.progress
        def pause(name,pct):
            progress(name,pct)
            if name=='int8.bin':s.call('pauseDownload',{})
        with patch.object(s.transfer,'progress',pause):
            s.call('models',dict(groups=['int8','bf16'],repair=True))
            paused=wait(s)
        assert paused['state']=='paused' and paused['percent']>0
        assert s.call('status',{})['models']['int8']['need']==1234
        assert not (path/'int8.bin').exists()
        s.call('models',paused['job'])
        assert wait(s)['state']=='done' and requests==[('asr',0),('shared',0),('bf16',0),('int8',0),('int8',2**20)]
        assert all(m['ok'] for m in s.model_inventory().values())
        assert s.opts['defaults']==dict(model='bf16',speed=1.3)
        print('PASS both main weights, one shared component, partial size, Range resume and SHA-256')
        target=path/'bf16.bin'
        bad=b'?'*len(content['bf16'])
        target.write_bytes(bad)
        s.call('models',dict(groups=['int8','bf16','asr','shared'],repair=False))
        assert 'bf16.bin' in wait(s)['msg'] and len(requests)==5 and target.read_bytes()==bad
        assert s.model_inventory()['bf16']['damaged'] and not s.model_inventory()['bf16']['ok']
        s.call('models',dict(groups=['bf16'],repair=True))
        assert wait(s)['state']=='done' and s.model_inventory()['bf16']['ok']
        assert len(requests)==6 and requests[-1]==('bf16',0)
        assert next(path.glob('bf16.bin.backup-*')).read_bytes()==bad and target.read_bytes()==content['bf16']
        print('PASS verify-only detects equal-length corruption, repair backs up and fetches only damage')
    finally:
        s.close()
        logging.shutdown()
    s=studio.Studio(profile)
    try:
        assert s.opts['defaults']==dict(model='bf16',speed=1.3) and not s.opts['autoASR']
        assert len(requests)==6 and not s.transfer.info['busy']
        print('PASS saved model, previous parameters and ASR preference survive restart')
    finally:
        s.close()
        logging.shutdown()
