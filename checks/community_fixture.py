"""Isolated WebView2 fixture. Replace only the network, exercise the real worker and FLAC import."""
import runpy,sys,uuid,json
from pathlib import Path
from community import Community, encode, GATEWAY, PACKS

assert Path(sys.argv[1]).resolve().parent.name.startswith('qa-')
def uid():return str(uuid.uuid4())
clip,pcm=encode(dict(file=Path(__file__).parent/'verified/QF-Voice-Studio试听.wav',name='轻声',text='你好，欢迎使用语音工作室。今天的天气真不错。'))
def row(role,game,state):
    return dict(id=uid(),role_name=role,game_name=game,author_name='测试作者',state=state,allow_guests=True,
        samples=[dict(clip,id=uid(),label=label) for label in ('轻声','欣喜','疑惑')])
public=[row('林汐','鸣潮','approved'),row('同名测试','原神','approved')]
posts=[row('撤回测试','绝区零','withdrawn'),row('待审测试','蔚蓝档案','pending')]
collection=Path(sys.argv[1]).parent/'data/voices/游戏原声'
collection.mkdir(parents=True,exist_ok=True)
testpack=row('本机角色','崩坏：星穹铁道','local')
for sample in testpack['samples']:sample['file']='test.flac'
(collection/'test.flac').write_bytes(pcm)
(collection/'avatar.png').write_bytes(Path('ui/brand.png').read_bytes())
(collection/'portraits.json').write_text(json.dumps({'崩坏：星穹铁道':{'本机角色':'avatar.png'}}))
(collection/'index.json').write_text(json.dumps([testpack]))
def request(self,method,path,body=None,**kwargs):
    if method=='GET' and path.startswith(PACKS+'?select=') and 'game_name' in path:return public
    assert method=='POST' and path==GATEWAY
    if body['op']=='audio':return pcm
    if body['op']=='mine':return posts
    if body['op']=='forget':
        entry=next(p for p in posts if p['id']==body['pack'] and p['state']=='withdrawn')
        posts.remove(entry)
        return 'removed'
    raise AssertionError('Unexpected operation during offline test')
Community.request=request
Community.device=lambda self,create=False:'a'*64
runpy.run_module('studio',run_name='__main__')
