"""End-to-end release probe. Uses the Studio's private ComfyUI and a new profile."""
import json, time, sys, wave
from pathlib import Path
from PIL import Image, ImageDraw
from vision import uri
from studio import Studio, write, gpu

root=Path('build/preferences')/time.strftime('qa-gpu-%Y%m%d-%H%M%S')
root=root.resolve()
models=Path('build/Studio/local-models.path').read_text('utf-8-sig').strip()
print(root,flush=True)
write(root/'settings.json',dict(root=str(root/'data'),models=models,boot='lazy',setup=True,updates='manual'))
s=Studio(root/'settings.json')
e=s.engine
observed=[]
free=e.free
def probe():
    kind=e.lastmodel
    start=gpu()['free']
    free()
    observed.append((kind,start))
    print('unload request',kind,'free before',start,flush=True)
e.free=probe

def wait(job):
    end=time.monotonic()+450
    while time.monotonic()<end:
        r=s.getjob(job)
        if r['state']=='done':
            assert not s.release_error and r['done']==r['total']
            return Path(r['output'])
        if r['state']=='failed':raise RuntimeError(r['error'])
        time.sleep(.2)
    raise TimeoutError(job)
def released(kind):
    key,before=observed[-1]
    assert e.lastmodel=='' and key==kind and e.status()=='已就绪'
    for _ in range(80):
        now=gpu()['free']
        if now-before>=900:break
        time.sleep(.25)
    print('free after',now,'delta',now-before,'MiB',flush=True)
    assert now-before>=900
    print('PASS actual GPU release',kind,flush=True)
def voice(*phrases):
    return s.submit(dict(name='显存测试',mode='design',instruction='轻松自然的普通话',model='int8',format='wav',
                         rows=[dict(text=t) for t in phrases]))
try:
    if '--asr-only' in sys.argv:
        s.call('settings',dict(opts=dict(boot='manual',autoASR=True,unloadAfterTask=True)))
        ref=s.add(Path('checks/verified/QF-Voice-Studio试听.wav'),'自动转录','', '测试角色')
        assert not s.status()['jobs'] and e.status()=='未启动' and Path(ref['file']).is_file()
        try:s.call('transcribe',dict(id=ref['id']))
        except ValueError as ex:assert '手动启动' in str(ex)
        else:raise AssertionError('transcription bypassed manual engine startup')
        print('PASS manual mode accepts sample without starting transcription')
        e.start()
        wait(s.call('transcribe',dict(id=ref['id'])))
        assert ref['text'].strip() and len(observed)==1 and not e.lastmodel and e.status()=='已就绪'
        print('PASS real ASR stores transcript then requests one unload, engine stays ready')
    elif '--image-only' not in sys.argv:
        a=wait(voice('欢迎使用语音工作室。'))
        assert a.is_file() and not observed and e.lastmodel=='int8'
        print('PASS default keeps model after generation',flush=True)
        s.call('settings',dict(opts=dict(unloadAfterTask=True)))
        for _ in range(60):
            if observed:break
            time.sleep(.25)
        released('int8')
        b=wait(voice('这是第一句。','接下来是第二句。'))
        with wave.open(str(b)) as sound:assert sound.getnframes()>12000
        assert len(observed)==2
        released('int8')
        print('PASS multi-line audio reloads once and unloads only at the job boundary',flush=True)
    if '--image' in sys.argv or '--image-only' in sys.argv:
        s.call('settings',dict(opts=dict(unloadAfterTask=True,imageEdge=512,imageChain=True)))
        im=Image.new('RGB',(640,480),'#eceff4')
        ImageDraw.Draw(im).ellipse((190,110,450,370),fill='#4276ef')
        mask=Image.new('RGBA',im.size,(0,0,0,0))
        ImageDraw.Draw(mask).ellipse((181,101,459,379),fill='white')
        def call(op,**kw):return s.call('image',dict(op=op,**kw))
        p=call('import',name='fixture.png',data=uri(im))
        assert p['draft']['chain'] and p['draft']['edge']==512
        call('save',project=p['id'],settings=dict(p['draft'],prompt='把蓝色圆形改为一个橙色的球体。',steps=3,strict=True),maskData=uri(mask))
        dest=wait(call('submit',project=p['id'])['job'])
        with Image.open(dest) as img:
            assert img.size==im.size and img.getpixel((1,1))==im.getpixel((1,1)) and img.getpixel((320,240))!=im.getpixel((320,240))
        released('image')
        print('PASS real image job and original resolution',flush=True)
finally:s.close()
