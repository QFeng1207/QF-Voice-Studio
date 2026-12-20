from studio import *
from tempfile import mkdtemp
import numpy as np
base=Path.cwd()/'checks/GPU'
root=Path(mkdtemp(dir=base,prefix='run-'))
print(root,flush=True)
write(root/'settings.json',dict(root=str(root),models=str(base/'models'),autoASR=False))
s=Studio(root/'settings.json')
def wait(id):
    for _ in range(700):
        j=s.getjob(id)
        if j['state'] in ('failed','done','cancelled'):
            assert j['state']=='done',dict(j)
            print('PASS job',id,j['mode'],j['done'],j['output'],flush=True)
            return json.loads(j['doc'])
        time.sleep(.45)
    raise TimeoutError()
try:
    r=s.add(base/'designint8.flac','旁白','你好，欢迎使用语音工作室。今天的天气真不错。','旁白')
    t=s.add(base/'designbf16.flac','小雨','让我们开始新的故事。','小雨')
    doc=dict(name='雨停以后',model='int8',mode='multi',seed=1,speed=1,lang='ZH',gap=.3,format='wav',text='旁白：雨停了。\n【小雨】我们出发吧。')
    doc['rows']=s.call('parse',dict(doc=doc))
    j=s.submit(doc)
    k=s.submit(dict(doc,mode='srt',rows=[dict(doc['rows'][0],start=0,end=2.2),dict(doc['rows'][1],start=1.7,end=3.7)],align='smart'))
    m=s.submit(copy.deepcopy(doc))
    s.action(m,'cancel')
    assert s.getjob(m)['state']=='cancelled'
    out=wait(j)
    sub=wait(k)
    a=audio.read_audio(out['result'])
    assert len(a)>24000 and max(abs(a))>.04
    for fmt in ('wav','flac','mp3'):
        paths=audio.export(sub,root/'out',['mix','clips','tracks','srt'],fmt)
        assert len(paths)==6
        tracks=[audio.read_audio(f) for f in paths[:3]]
        assert len({len(x) for x in tracks})==1
        assert np.max(abs(tracks[2][:int(1.6*24000)]))<.01
        assert all(max(abs(a))>.02 for a in tracks)
        print('PASS 3 tracks',fmt,len(tracks[0]),flush=True)
    p=s.save(out,portable=True)
    dup=open_project(Path(p),root)
    assert all(Path(x[k]).exists() for x,k in file_links(dup))
    print('PASS portable',p,flush=True)
    doc=copy.deepcopy(out)
    doc['redo']=[1]
    doc['rows'][1]['text']='我们一起去公园吧。'
    newer=wait(s.submit(doc))
    assert out['rows'][0]['audio']==newer['rows'][0]['audio'] and out['rows'][1]['audio']!=newer['rows'][1]['audio']
    print('PASS selective redo and cancellation',flush=True)
finally:s.close()
