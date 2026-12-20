import time,json,traceback,sys,shutil
from engine import *
r=Path.cwd()/'checks/GPU'
e=Engine(r,r/'models')
def say(*a):print(time.strftime('%H:%M:%S'),*a,flush=True)
def test(mode,model,text,ref=None,prev=None):
    say('start',mode,model,gpu())
    p=e.render(dict(mode=mode,model=model,instruction='年轻的女性，清晰、自然、温和。' if mode=='design' else ''),dict(text=text),ref,prev)
    if mode=='asr':
        say(mode,p)
        assert len(p)>2
        return
    dest=r/(mode+model+('2' if prev else '')+'.flac')
    shutil.copy2(p,dest)
    say('ok',mode,dest.name,dest.stat().st_size,gpu())
    assert dest.stat().st_size>6000
    return {'file':str(dest),'text':text,'audio':str(dest)}
try:
    e.start()
    say('engine',e.url,e.api('/system_stats')['devices'][0]['name'])
    for name in ['BreezeTTS2LoadModel','Qwen3ASRLoader','SaveAudioAdvanced','AudioConcat','easy forLoopEnd','LocalTTSSplitter']:
        say(name,name in e.api('/object_info/'+urllib.parse.quote(name)))
    ref=test('design','int8','你好，欢迎使用语音工作室。今天的天气真不错。')
    for fn,args in [('basic',('int8','这是一段本地合成的测试语音。',ref)),('advanced',('int8','窗外的雨，慢慢停了。',ref)),('asr',('asr','',ref)),('design',('bf16','让我们开始新的故事。'))]:
        try:
            row=test(fn,*args)
            if fn=='advanced':test(fn,'int8','一束阳光照在窗台上。',ref,row)
        except Exception:traceback.print_exc()
finally:e.stop()
