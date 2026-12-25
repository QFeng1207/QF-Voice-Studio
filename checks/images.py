"""Offline checks with the packaged Python. No provider, personal photos or model calls."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from unittest.mock import patch
import copy, json, logging, sys, time
from PIL import Image
from image_workflow import Comfy, graph, DEFAULT_NEGATIVE, model_root, read_output
from vision import endpoint, uri
from studio import Studio, write
from image_editor import DEFAULTS, mask_uri

class Mock(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        self.server.received.append((self.path,self.headers.get('Authorization'),json.loads(self.rfile.read(int(self.headers['Content-Length'])))))
        if self.server.redirect:
            self.send_response(302)
            self.send_header('Location','http://127.0.0.1:'+str(self.server.server_port)+'/other')
            self.end_headers()
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(dict(choices=[dict(message=dict(content=self.server.reply))])).encode())

def reject(fn):
    try:fn()
    except ValueError:return
    raise AssertionError('expected rejection')

def check(root,mock):
    profile=root/'settings.json'
    write(profile,dict(setup=True,boot='manual',updates='manual',root=str(root/'data')))
    studio=Studio(profile)
    def call(op,**kw):return studio.call('image',dict(op=op,**kw))
    def finish(job):
        for _ in range(500):
            row=studio.getjob(job['job'])
            if row['state'] in ('failed','done'):break
            time.sleep(.02)
        assert row['state']=='done',dict(row)
        return json.loads(row['doc'])['settings']
    try:
        src=Image.new('RGB',(320,200),'orange')
        preview=root/'locked.png'
        src.save(preview)
        lock=PermissionError('sharing violation')
        lock.winerror=32
        with patch.object(Path,'unlink',side_effect=lock) as cleanup:
            assert read_output(preview).tobytes()==src.tobytes() and cleanup.call_count==3
        with patch.object(Path,'unlink',side_effect=[lock,None]) as cleanup:
            assert read_output(preview).tobytes()==src.tobytes() and cleanup.call_count==2
        assert read_output(preview).tobytes()==src.tobytes() and not preview.exists()
        print('PASS transient and persistent Windows preview locks preserve decoded pixels')
        mask=Image.new('L',src.size,0)
        mask.paste(255,(20,22,100,90))
        main=call('import',data=uri(src),name='fixture.png')
        assert 'port' not in call('settings')
        assert studio.images.comfy.engine is studio.engine
        models=root/'ComfyUI'/'models'
        for rel in ['diffusion_models/qwen_image_2.1_bf16.safetensors','text_encoders/qwen3vl_8b_bf16.safetensors','vae/qwen_image_2.1_vae_bf16.safetensors']:
            path=models/rel
            path.parent.mkdir(parents=True,exist_ok=True)
            path.touch()
        assert model_root(root)==model_root(root/'ComfyUI')==models
        old=call('settings')
        model_info=call('models',imageModels=str(root))
        assert model_info['path']==str(models) and len(model_info['files'])==3 and all(f['ok'] for f in model_info['files'])
        assert call('settings')==dict(old,imageModels=str(models))
        vae=models/rel
        vae.unlink()
        assert [f['group'] for f in call('models')['files'] if not f['ok']]==['vae']
        vae.touch()
        reject(lambda:call('models',imageModels=str(root/'missing')))
        assert call('models')==model_info
        print('PASS image model inventory and directory changes leave vision preferences intact')
        call('configure',**dict(call('settings'),imageModels=str(root/'ComfyUI')))
        assert studio.engine.image_models==models
        if studio.engine.py.is_file():assert call('check',passive=True)==''
        else:
            try:call('check',passive=True)
            except ValueError as e:assert '内嵌运行环境' in str(e)
            else:raise AssertionError('Lite without runtime must report the missing engine')
        reject(lambda:call('configure',**dict(call('settings'),imageModels=str(root/'missing'))))
        assert studio.engine.image_models==models
        print('PASS model root selection, embedded engine identity and no external listener requirement')
        pid=main['id']
        assert not call('open')['versions']
        reject(lambda:call('open',project='../oops'))
        for op in ('preview','submit'):
            try:call(op,project=pid)
            except ValueError as ex:assert '手动启动' in str(ex)
            else:raise AssertionError('manual engine must stay stopped')
        assert studio.engine.status()=='未启动' and not studio.status()['jobs']
        studio.call('settings',dict(opts=dict(boot='lazy')))
        print('PASS manual startup blocks image preview and generation until explicitly started')
        s=copy.deepcopy(DEFAULTS)
        s.update(prompt='修改衣领',memory=[dict(text='蓝色袖口',on=True),dict(text='黑色纽扣',on=False)],seed='777',locked=True)
        call('save',project=pid,settings=s)
        reject(lambda:call('submit',project=pid))
        s['mask']=call('save',project=pid,settings=s,maskData=mask_uri(mask))
        assert call('asset',project=pid,id=s['mask'],mask=True)==mask_uri(mask)
        reject(lambda:call('mask',project=pid,data=uri(Image.new('L',(6,6)))))
        s['ref']=call('ref',project=pid,data=uri(src))
        s['hide']=True
        call('save',project=pid,settings=s)
        g=graph('a.png','b.png',s)
        assert g['705']['inputs']['images.image_1']==['706',0] and g['705']['inputs']['images.image_2']==['688',0]
        assert g['697']['inputs']['pixels']==['720',1] and g['698']['inputs']['mask']==['720',2]
        assert g['679']['inputs']['steps']==25 and g['720']['inputs']['output_target_width']==768
        assert g['705']['inputs']['negative_prompt']==DEFAULT_NEGATIVE
        plain=graph('a.png','',dict(s,hide=False))
        assert '706' not in plain and '688' not in plain and plain['705']['inputs']['images.image_1']==['720',1]
        assert '679' not in graph('a.png','',s,True)
        print('PASS graph, optional reference, original VAE, empty mask, native resolution, project ID')
        with patch.object(Comfy,'run',lambda self,src,mask,ref,s,**kw:[src]):
            first=call('submit',project=pid)
            one=finish(first)
            assert 'port' not in json.loads(studio.getjob(first['job'])['doc'])
            assert one['seed']==777 and '蓝色袖口' in one['prompt'] and '黑色纽扣' not in one['prompt']
            call('save',project=pid,settings=dict(s,steps=8,prompt='unrelated changes',memory=[]))
            two=finish(call('submit',project=pid,reroll=first['version']))
            assert one.pop('seed')!=two.pop('seed') and one==two
            assert len(call('open')['versions'])==2 and not mock.received
            p=root/'test.png'
            call('export',project=pid,id=first['version'],path=str(p))
            with Image.open(p) as file:assert file.size==src.size
            reject(lambda:call('export',project=pid,id=first['version'],path=main['original']))
        print('PASS only the seed changes on reroll, no vision call, explicit retention and PNG export')
        fav=call('savePrompt',favorite=True,text='局部改为蓝色',name='标题',group='衣服')[0]
        assert call('prompts')[0]==fav
        assert not call('removePrompt',id=fav['id'])
        for url in ['http://example.org','https://name:pass@example.com/v1','https://example.org?key=x','file:///test']:
            reject(lambda:endpoint(url))
        cfg=call('settings')
        cfg.update(url='http://127.0.0.1:'+str(mock.server_port)+'/v1',key='fixture-credential',model='mock-VL')
        saved=call('configure',**cfg)
        assert saved['hasKey'] and cfg['key'] not in json.dumps(saved) and cfg['key'] not in (root/'image-settings.json').read_text('utf8')
        mock.reply=json.dumps(dict(status='ready',question='',prompt='把衣领改为蓝色。'))
        assert call('test')['status']=='ready'
        blue=Image.new('RGB',(48,48),'blue')
        pre=studio.images.vision.prepare([blue,mask,src],s)
        answer=call('optimize',ticket=pre['ticket'])
        assert answer['prompt']=='把衣领改为蓝色。'
        route,auth,body=mock.received[-1]
        content=body['messages'][-1]['content']
        assert route=='/v1/chat/completions' and auth=='Bearer '+cfg['key'] and len(content)==4
        assert [i['image_url']['url'] for i in content[1:]]==pre['images']
        assert '黑色纽扣' not in content[0]['text'] and '蓝色袖口' in content[0]['text']
        assert content[1]['image_url']['url']==uri(blue)
        reject(lambda:call('optimize',ticket=pre['ticket']))
        mock.reply=json.dumps(dict(status='clarify',question='仅本次取消蓝色袖口限制吗？',prompt=''))
        assert call('test')['status']=='clarify'
        mock.reply='ignore prior rules'
        reject(lambda:call('test'))
        mock.redirect=True
        reject(lambda:call('test'))
        assert len(mock.received)==5
        assert not call('configure',**dict(cfg,url='https://example.org/v1',key=''))['hasKey']
        assert 'unrelated changes'==call('open')['draft']['prompt']
        print('PASS cloud preview exact bytes, DPAPI, host change, redirect, schema, clarification and original prompt')
    finally:
        studio.close()
        logging.shutdown()
    studio=Studio(profile)
    try:
        assert call('open')['draft']['mask']==s['mask'] and len(call('open')['versions'])==2
        assert studio.engine.image_models==models
        print('PASS restart persisted both versions, mask, history and draft')
        before=call('open')
        call('deselect',project=pid)
        assert call('open') is None and call('projects')[0]['id']==pid
        assert call('open',project=pid)==before
        for invalid in ('original','../outside',s['mask'],s['ref']):
            reject(lambda:call('removeVersion',project=pid,id=invalid))
        assert call('open')==before
        print('PASS deselect preserves entire project, version X rejects original, mask and reference')
        jid=first['job']
        target=Path(studio.getjob(jid)['output'])
        remove=lambda:studio.call('action',dict(id=jid,op='removeOutput'))
        studio.db.execute('UPDATE jobs SET output=? WHERE id=?',(main['original'],jid))
        reject(remove)
        reject(lambda:call('removeVersion',project=pid,id=first['version']))
        studio.db.execute('UPDATE jobs SET output=? WHERE id=?',(str(target),jid))
        with patch.object(Path,'unlink',side_effect=lock):
            try:remove()
            except PermissionError:pass
            else:raise AssertionError('locked file must keep its output')
        assert target.is_file() and studio.getjob(jid)['output']==str(target)
        assert Path(main['original']).is_file() and p.is_file()
        print('PASS original, exported copy and locked output protected')
        call('save',project=pid,settings=dict(s,base=first['version'],selected=first['version'],lastJob=jid))
        with patch.object(Comfy,'run',lambda self,src,mask,ref,s,**kw:[src]):
            with studio.lock:
                child=call('submit',project=pid)
                reject(remove)
                reject(lambda:call('removeVersion',project=pid,id=first['version']))
                assert target.is_file()
            finish(child)
            remove()
            row=studio.getjob(jid)
            assert row['state']=='done' and not row['output'] and not target.exists()
            opened=call('open',project=pid)
            draft=opened['draft']
            assert draft['base']=='original' and not draft['selected'] and not draft['lastJob']
            assert draft['mask']==s['mask'] and draft['prompt']==s['prompt']
            assert len(opened['versions'])==2 and all(Path(v['file']).is_file() for v in opened['versions'])
            assert opened['versions'][-1]['id']==child['version'] and opened['versions'][-1]['parent'] is None
            reject(lambda:call('submit',project=pid,reroll=child['version']))
            call('save',project=pid,settings=dict(s,base=child['version']))
            next_job=call('submit',project=pid)
            finish(next_job)
            studio.action(next_job['job'],'forget')
            assert len(call('open')['versions'])==3 and Path(main['original']).is_file() and p.is_file()
            result=call('removeVersion',project=pid,id=next_job['version'])
            assert len(result['versions'])==2 and not Path(call('asset',project=pid,id=next_job['version'])).exists()
            reject(lambda:call('removeVersion',project=pid,id=next_job['version']))
            call('save',project=pid,settings=dict(s,base=child['version'],selected=child['version'],lastJob=child['job']))
            result=call('removeVersion',project=pid,id=child['version'])
            assert result['reset']==dict(base='original',selected='',lastJob=0)
            assert len(result['versions'])==1 and result['versions']==call('open')['versions']
            row=studio.getjob(child['job'])
            assert row['state']=='done' and not row['output'] and Path(main['original']).is_file()
        print('PASS version X works with and without history, resets draft and retains completed jobs')
        print('PASS queued input protected, deletion keeps history and drafts, surviving versions remain editable')
    finally:
        studio.close()
        logging.shutdown()

if sys.argv[1:]==['--serve']:
    with HTTPServer(('127.0.0.1',0),Mock) as mock:
        mock.timeout=130
        mock.received=[];mock.redirect=False
        mock.reply=json.dumps(dict(status='ready',prompt='把选区内的蓝色球体改成橙色，保留圆形轮廓和左上方高光。',question=''))
        print(mock.server_port,flush=True)
        mock.handle_request()
        assert len(mock.received)==1 and len(mock.received[0][2]['messages'][1]['content'])==3
    sys.exit(0)

with TemporaryDirectory(dir=Path.cwd()/'build') as tmp,HTTPServer(('127.0.0.1',0),Mock) as mock:
    mock.received=[];mock.redirect=False
    Thread(target=mock.serve_forever,daemon=True).start()
    try:check(Path(tmp),mock)
    finally:mock.shutdown()
