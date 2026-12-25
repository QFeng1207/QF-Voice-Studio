"""Loopback-only speech gateway. The desktop is the only configuration client."""
import copy
import hashlib
import hmac
import json
import re
import secrets
import socket
import tempfile
import threading
import time
import uuid
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import audio
from qf_link import protect

HOST = '127.0.0.1'
TYPES = {'mp3':'audio/mpeg','flac':'audio/flac','wav':'audio/wav'}
DEFAULTS = dict(port=9880,auto=False,preload=False,fast=True,idle=15,ttl=15,model='int8',default='',voices={},apps={})
ALIAS = re.compile(r'[a-z0-9][a-z0-9_-]{0,47}')
END = ('done','failed','cancelled')


class Rejected(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status=status


def require(ok,msg='请求参数无效',status=400):
    if not ok:raise Rejected(msg,status)


def number(value,low,high,integer=False):
    require(type(value) in ((int,) if integer else (float,int)) and low<=value<=high,f'请输入 {low} 到 {high} 之间的数值')
    return value


def label(value,length=64):
    require(isinstance(value,str) and len(value)<=length and '\x00' not in value,'名称或文本无效')
    value.encode('utf8')
    return value.strip()


def digest(value):
    return hashlib.sha256(value.encode('utf8')).hexdigest()


class LocalServer(ThreadingHTTPServer):
    allow_reuse_address=False
    request_queue_size=12
    def server_bind(self):
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        self.slots=threading.BoundedSemaphore(24)
        super().server_bind()

    def process_request(self,request,address):
        request.settimeout(12)
        if self.slots.acquire(False):
            return super().process_request(request,address)
        self.shutdown_request(request)

    def process_request_thread(self,*args):
        try:super().process_request_thread(*args)
        finally:self.slots.release()

    def handle_error(self,*args):
        # Request bodies, URLs and authorization headers are never logged.
        pass


class Handler(BaseHTTPRequestHandler):
    server_version='QF STUDIO'
    sys_version=''
    def log_message(self,*args):pass

    def reply(self,status,body,mime='application/json; charset=utf-8'):
        if not isinstance(body,bytes):
            body=json.dumps(body,ensure_ascii=False,allow_nan=False).encode('utf8')
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        if status==429:self.send_header('Retry-After','10')
        self.end_headers()
        self.wfile.write(body)

    def dispatch(self):
        svc=self.server.service
        path=self.path
        port=self.server.server_port
        require(self.headers.get('Host','').lower() in (f'127.0.0.1:{port}',f'localhost:{port}') and not self.headers.get('Origin'),'仅允许本机应用调用',403)
        auth=self.headers.get('Authorization','')
        require(auth.startswith('Bearer ') and len(auth)<256,'请提供 API Key',401)
        key=digest(auth[7:])
        app=svc.authorize(key,self.server)
        if self.command=='GET':
            if path=='/api/v1/health':
                return self.reply(200,dict(status='ok',engine=svc.studio.engine.status(),queue=svc.waiting()))
            if path=='/v1/models':
                inv=svc.studio.model_inventory()
                names=[k for k in ('int8','bf16') if inv[k]['ok'] and inv['shared']['ok']]
                models=(['breezetts2'] if names else [])+['breezetts2-'+k for k in names]
                return self.reply(200,dict(object='list',data=[dict(id=m,object='model',owned_by='local',created=0) for m in models]))
            if path=='/v1/voices':
                return self.reply(200,svc.list_voices(app))
        if self.command=='POST':
            require(not self.headers.get('Transfer-Encoding') and len(self.headers.get_all('Content-Length',[]))<=1,'请求体格式无效')
            raw_len=self.headers.get('Content-Length','0')
            require(raw_len.isdecimal() and len(raw_len)<8 and int(raw_len)<=32768,'请求过大',413)
            if path in ('/v1/audio/speech','/api/v1/generate'):
                require(self.headers.get_content_type()=='application/json','请使用 application/json',415)
                raw=self.rfile.read(int(raw_len))
                data=json.loads(raw.decode('utf-8'))
                require(isinstance(data,dict))
                sync=path=='/v1/audio/speech'
                task=svc.enqueue(app,key,data,self.headers.get('Idempotency-Key',''),sync)
                if not sync:return self.reply(202,svc.public(task))
                if not task['event'].wait(180):
                    svc.cancel(task)
                    raise Rejected('合成超时，任务已取消',504)
                require(task['state']=='done',task.get('error') or '任务已取消',503)
                svc.authorize(key,self.server)
                return self.send_audio(svc,app,task['id'])
        match=re.fullmatch(r'/api/v1/tasks/([a-f0-9]{32})(?:/(audio|cancel))?',path)
        if match:
            ident,action=match.groups()
            if self.command=='GET' and action=='audio':return self.send_audio(svc,app,ident)
            if self.command=='GET' and not action or self.command=='POST' and action=='cancel':
                task=svc.owned(app,ident)
                if action:svc.cancel(task)
                return self.reply(200,svc.public(task))
        raise Rejected('接口不存在',404)

    def send_audio(self,svc,app,ident):
        task=svc.owned(app,ident)
        require(task['state']=='done','音频尚未就绪',409)
        try:content=Path(task['output']).read_bytes()
        except OSError:raise Rejected('音频已过期',410) from None
        self.reply(200,content,TYPES[task['format']])

    def do_GET(self):
        try:self.dispatch()
        except Rejected as ex:self.reply(ex.status,dict(error=dict(message=str(ex),code=ex.status)))
        except (ValueError,UnicodeError,RecursionError,TypeError):
            self.reply(400,dict(error=dict(message='请检查 JSON 和参数类型',code=400)))
        except (ConnectionError,TimeoutError):pass
        except Exception:self.reply(500,dict(error=dict(message='语音服务暂时不可用',code=500)))
    do_POST=do_GET


class SpeechService:
    def __init__(self,studio,read,write):
        self.studio=studio
        self.lock=studio.lock
        self.write=write
        self.path=studio.config.parent/'speech-api.json'
        self.link=studio.config.parent/'astrbot-link.json'
        self.cfg={**copy.deepcopy(DEFAULTS),**read(self.path,{})}
        self.cache=studio.paths['cache']/'api-speech'
        self.cache.mkdir(exist_ok=True)
        self.server=None
        self.problem=''
        self.tasks={}
        self.pending=deque()
        self.hits={}
        self.current=None
        self.warm=False
        self.burst=0
        self.idle_since=0
        self.test_key=secrets.token_urlsafe(32)
        self.studio.db.execute("""CREATE TABLE IF NOT EXISTS speech_usage(
        created REAL,app TEXT,alias TEXT,chars INTEGER,state TEXT,seconds REAL,elapsed REAL,ref TEXT)""")
        self.studio.db.execute('DELETE FROM speech_usage WHERE created<?',(time.time()-30*86400,))
        for p in self.cache.iterdir():
            if re.fullmatch(r'[0-9a-f]{32}\.(wav|mp3|flac)',p.name) and p.is_file():
                try:p.unlink()
                except OSError:pass
        if self.cfg['auto']:
            try:self.start()
            except ValueError as ex:self.problem=str(ex)

    def start(self):
        if self.server:return
        try:server=LocalServer((HOST,self.cfg['port']),Handler)
        except OSError as ex:raise ValueError('端口已占用或不可用，请更换服务端口') from ex
        server.service=self
        self.server=server
        self.problem=''
        threading.Thread(target=server.serve_forever,args=(.15,),daemon=True).start()
        if self.cfg['preload'] and self.studio.opts.get('boot')!='manual':
            self.warm=True
            self.studio.wake.set()

    def stop(self):
        with self.lock:
            server,self.server=self.server,None
            self.warm=False
            for t in list(self.tasks.values()):
                if t['state'] not in END:self.cancel(t)
            if self.current:self.current['cancel']=True
        if server:
            server.shutdown()
            server.server_close()

    def available(self,voice):
        samples={s['id']:s for s in self.studio.lib['samples']}
        for ident in (voice['sample'],voice.get('backup')):
            s=samples.get(ident)
            if s and s.get('text','').strip() and Path(s['file']).is_file():return s

    def authorize(self,key,server):
        with self.lock:
            require(server is self.server and not self.studio.exit,'服务已停止',503)
            if hmac.compare_digest(key,digest(self.test_key)):
                return dict(id='_test',name='本机测试',voices=list(self.cfg['voices']),rpm=30,limit=1000,enabled=True)
            for ident,a in self.cfg['apps'].items():
                if a['enabled'] and hmac.compare_digest(key,a['hash']):return dict(a,id=ident)
        raise Rejected('密钥无效或已停用',401)

    def list_voices(self,app):
        with self.lock:
            voices=[dict(id=k,name=v['name'],adjust=v['adjust'] and v['mode']=='advanced',speed_adjust=v['adjust'],speed=v['speed'])
                    for k,v in self.cfg['voices'].items() if k in app['voices'] and self.available(v)]
            choice=self.cfg['default']
            if not any(v['id']==choice for v in voices):choice=voices[0]['id'] if voices else ''
            return dict(data=voices,default=choice,limit=app['limit'])

    def settings(self):
        with self.lock:
            cfg=copy.deepcopy(self.cfg)
            for a in cfg['apps'].values():
                a.pop('hash',None)
                a.pop('paired',None)
            for v in cfg['voices'].values():v['ready']=bool(self.available(v))
            return cfg

    def update(self,op,data):
        if op=='stop':
            self.stop()
            self.cfg['auto']=False
        elif op=='start':self.start()
        elif op in ('preview','previewStart'):
            require(self.server,'请先启动服务')
            key=digest(self.test_key)
            task=self.enqueue({},key,data,'',True)
            if op=='previewStart':return self.public(task)
            if not task['event'].wait(180):
                self.cancel(task)
                raise ValueError('测试合成超时，任务已取消')
            require(task['state']=='done',task.get('error') or '测试合成失败')
            return task['output']
        elif op=='cancel':
            with self.lock:
                if data['id'] in self.tasks:self.cancel(self.tasks[data['id']])
                return
        elif op=='warm':
            require(self.server,'请先启动服务')
            require(self.studio.opts.get('boot')!='manual' or self.studio.engine.status()=='已就绪','请先在引擎页启动 ComfyUI')
            self.warm=True
            self.studio.wake.set()
            return
        elif op=='clear':
            with self.lock:
                self.studio.db.execute('DELETE FROM speech_usage')
                self.cleanup(True)
                return
        else:
            with self.lock:return self.configure(op,data)
        self.write(self.path,self.cfg)
        return self.settings()

    def configure(self,op,d):
        cfg=copy.deepcopy(self.cfg)
        apps,voices=cfg['apps'],cfg['voices']
        ident=d.get('id','')
        key=None
        if op=='options':
            port=number(d['port'],1024,65535,True)
            require(not self.server or port==cfg['port'],'请先停止服务再更换端口')
            require(d['model'] in ('int8','bf16') and (not d['default'] or d['default'] in voices))
            cfg.update(port=port,model=d['model'],default=d['default'],auto=bool(d['auto']),fast=bool(d['fast']),
                preload=bool(d['preload']),idle=number(d['idle'],0,240,True),ttl=number(d['ttl'],1,1440,True))
            self.problem=''
        elif op=='voice':
            alias=label(d['alias']).lower()
            require(ALIAS.fullmatch(alias) and alias not in ('alloy','default'),'别名使用小写英文、数字、下划线或短横线，不能用 alloy 或 default')
            require((not ident and alias not in voices) or (ident==alias and alias in voices),'别名已存在或已更改')
            name=label(d['name']) or alias
            require(d['mode'] in ('basic','advanced') and d['model'] in ('','int8','bf16'))
            v=dict(name=name,sample=d['sample'],backup=d.get('backup',''),mode=d['mode'],model=d['model'],
                speed=number(d['speed'],.5,2),seed=number(d['seed'],0,2147483647,True),
                emotion=label(d.get('emotion',''),120),adjust=bool(d['adjust']))
            require(self.available({**v,'backup':''}),'请选择已转录、文件可用的参考样本')
            if v['backup']:require(v['backup']!=v['sample'] and self.available(dict(sample=v['backup'])),'备用样本不可用或与主样本相同')
            voices[alias]=v
            if not cfg['default']:cfg['default']=alias
        elif op=='dropVoice':
            require(ident in voices)
            del voices[ident]
            if ident==cfg['default']:cfg['default']=next(iter(voices),'')
            for a in apps.values():
                a['voices']=[v for v in a['voices'] if v!=ident]
                if not a['voices']:a['enabled']=False
        elif op in ('app','reset','toggle','remove'):
            if op!='app' or ident:require(ident in apps,'应用已移除')
            if op=='remove':del apps[ident]
            elif op=='toggle':
                require(apps[ident]['voices'],'请先授权音色')
                apps[ident]['enabled']=not apps[ident]['enabled']
            else:
                if op=='app':
                    name=label(d['name'],40)
                    allowed=list(dict.fromkeys(d['voices']))
                    require(name and allowed and all(v in voices for v in allowed),'请填写应用名并至少授权一个音色')
                    if not ident:ident=uuid.uuid4().hex
                    old=apps.get(ident,{})
                    bot=bool(d.get('bot'))
                    require(not bot or not any(k!=ident and a.get('bot') for k,a in apps.items()),'已有配对的 AstrBot，请编辑现有应用')
                    mode=d.get('reply','smart')
                    require(mode in ('off','voice','both','smart','random'))
                    admins=label(d.get('admins',''),240)
                    require(not admins or re.fullmatch(r'[0-9]+(?:[\s,，]+[0-9]+)*',admins),'QQ 号用逗号分隔')
                    apps[ident]=dict(old,name=name,voices=allowed,rpm=number(d['rpm'],1,300,True),limit=number(d['limit'],1,2000,True),
                        enabled=old.get('enabled',True),bot=bot,admins=admins,reply=mode,probability=number(d.get('probability',30),0,100,True))
                a=apps[ident]
                if op=='reset' or 'hash' not in a or a.get('bot')!=self.cfg['apps'].get(ident,{}).get('bot'):
                    key='sk-qf-'+secrets.token_urlsafe(32)
                    a.update(hash=digest(key),suffix=key[-5:])
                    if a.get('bot'):a['paired']=protect(key)
                    else:a.pop('paired',None)
        else:raise ValueError('未识别的配置操作')
        bot=next((a for a in apps.values() if a.get('bot')),None)
        if bot and bot['enabled']:
            self.write(self.link,dict(port=cfg['port'],secret=bot['paired'],reply=bot['reply'],
                probability=bot['probability'],admins=re.findall(r'\d+',bot['admins'])))
        elif any(a.get('bot') for a in self.cfg['apps'].values()):self.link.unlink(missing_ok=True)
        self.write(self.path,cfg)
        for task in list(self.tasks.values()):
            if task['owner']=='_test':continue
            a=apps.get(task['owner'])
            if not a or not a['enabled'] or task['alias'] not in a['voices'] or a['hash']!=task['key']:
                self.cancel(task)
        self.cfg=cfg
        return dict(config=self.settings(),key=key if key and not apps[ident].get('bot') else None)

    def enqueue(self,app,key,data,retry,sync):
        with self.lock:
            require(self.server is not None,'应用未授权',403)
            app=self.authorize(key,self.server)
            require(not (set(data)-{'model','voice','input','text','emotion','instructions','speed','seed','response_format','format','stream_format'}),'请求包含不支持的字段')
            require(data.get('stream_format','audio')=='audio','仅支持音频响应')
            text=label(data.get('input',data.get('text','')),app['limit'])
            require(text,'请输入合成文本')
            choice=data.get('voice','default')
            if choice in ('default','alloy',''):choice=self.list_voices(app)['default']
            require(isinstance(choice,str) and choice in app['voices'],'音色未授权或不可用',403)
            v=self.cfg['voices'][choice]
            sample=self.available(v)
            require(sample,'音色录音不可用，请检查映射',409)
            model=v['model'] or self.cfg['model']
            requested=data.get('model','breezetts2')
            require(requested in ('breezetts2','tts-1','tts-1-hd','gpt-4o-mini-tts','breezetts2-int8','breezetts2-bf16'),'未找到语音模型')
            if requested.startswith('breezetts2-') and requested.split('-')[-1]!=model:
                require(v['adjust'] and not v['model'],'此音色已锁定模型',403)
                model=requested.split('-')[-1]
            fmt=data.get('response_format',data.get('format','mp3' if sync else 'wav'))
            require(fmt in TYPES,'仅支持 wav、mp3、flac')
            emotion=label(data.get('instructions',data.get('emotion',v['emotion'])),120)
            speed=number(data.get('speed',v['speed']),.5,2)
            seed=number(data.get('seed',v['seed']),0,2147483647,True)
            if not v['adjust']:
                require((speed,seed,emotion)==(v['speed'],v['seed'],v['emotion']),'音色参数已锁定',403)
            if v['mode']=='basic':
                require(not data.get('emotion') and not data.get('instructions'),'基础克隆不支持情绪控制')
                emotion=''
            request_hash=digest(json.dumps([choice,text,model,speed,seed,emotion,fmt,sample['id']],ensure_ascii=False))
            require(not retry or re.fullmatch(r'[\w.:-]{1,128}',retry),'请求标识无效')
            now=time.time()
            for task in reversed(list(self.tasks.values())):
                if task['key']!=key:continue
                if retry and task['retry']==retry:
                    require(task['fingerprint']==request_hash,'同一请求标识对应不同参数',409)
                    return task
                if not retry and task['state'] in ('queued','working') and not task['cancel'] and task['fingerprint']==request_hash:
                    return task
            hits=self.hits.setdefault(app['id'],deque())
            while hits and hits[0]<now-60:hits.popleft()
            require(len(hits)<app['rpm'] and self.waiting()<20,'调用过于频繁，请稍后重试',429)
            s=self.studio
            require(s.engine.py.is_file(),'请先安装运行环境',503)
            require(not s.transfer.info['busy'],'资源更新中',503)
            require(s.opts.get('boot')!='manual' or s.engine.status()=='已就绪','请在引擎页启动服务',503)
            inv=s.model_inventory()
            require(inv[model]['ok'] and inv['shared']['ok'],'模型未配置完整',503)
            doc=dict(name='speech',mode=v['mode'],lang='ZH',text=text,model=model,format=fmt,voice=sample['id'],
                     speed=speed,instruction=emotion,seed=seed,completed=[],fade=35,pad=70)
            doc['rows']=audio.parse(doc,{})
            for row in doc['rows']:row['sample']=dict(sample)
            hits.append(now)
            job=dict(id=uuid.uuid4().hex,owner=app['id'],name=app['name'],key=key,alias=choice,created=now,
                     fingerprint=request_hash,retry=retry,state='queued',cancel=False,format=fmt,chars=len(text),
                     doc=doc,total=len(doc['rows']),event=threading.Event(),model=model)
            self.tasks[job['id']]=job
            self.pending.append(job)
            self.studio.wake.set()
            return job

    def owned(self,app,ident):
        with self.lock:
            task=self.tasks.get(ident)
            require(task and task['owner']==app['id'] and task['alias'] in app['voices'] and
                    (app['id']=='_test' or task['key']==app['hash']),'任务不存在或已过期',404)
            return task

    def public(self,t):
        with self.lock:
            return dict(id=t['id'],state=t['state'],voice=t['alias'],format=t['format'],total=t['total'],
                        done=len(t['doc']['completed']) if 'doc' in t else t.get('done',0),
                        duration=t.get('duration',0),error=t.get('error',''))

    def waiting(self):
        with self.lock:return sum(t['state']=='queued' for t in self.pending)

    def cancel(self,t):
        with self.lock:
            if t['state'] in END:return
            t['cancel']=True
            if t['state']=='queued':
                self.pending.remove(t)
                self.finish(t,'cancelled')
            else:t['state']='cancelling'

    def finish(self,t,state,error=''):
        now=time.time()
        doc=t.pop('doc')
        done=len(doc['completed'])
        duration=round(sum(r.get('duration',0) for r in doc['rows']),3) if state=='done' else 0
        t.update(state=state,error=error,ended=now,done=done,duration=duration)
        t['event'].set()
        self.studio.db.execute('INSERT INTO speech_usage VALUES (?,?,?,?,?,?,?,?)',
            (t['created'],t['name'],t['alias'],t['chars'],state,duration,now-t['created'],t['id']))

    def cleanup(self,all_done=False):
        now=time.time()
        for ident,t in list(self.tasks.items()):
            if t['state'] not in END or not all_done and now-t['ended']<self.cfg['ttl']*60:continue
            if 'output' in t:
                try:Path(t['output']).unlink(missing_ok=True)
                except OSError:continue
            del self.tasks[ident]

    def take(self,desktop):
        self.cleanup()
        if not self.server:return None
        if desktop and (not self.cfg['fast'] or self.burst>=2 or not self.pending or self.pending[0]['chars']>180):
            self.burst=0
            self.idle_since=0
            return None
        if self.pending:
            self.burst=self.burst+1 if desktop else 0
            job=self.pending.popleft()
            job['state']='working'
            self.current=job
            self.warm=False
            return job
        if self.warm:
            self.warm=False
            self.current=dict(warm=True,cancel=False,model=self.cfg['model'])
            return self.current
        if self.idle_since and self.cfg['idle'] and time.monotonic()-self.idle_since>=self.cfg['idle']*60:
            self.idle_since=0
            if self.studio.engine.lastmodel not in ('','image'):return {'free':True}
        return None

    def render(self,t):
        state='done'
        error=''
        try:
            if t.get('free'):
                self.studio.engine.free()
            elif t.get('warm'):
                self.problem=''
                e=self.studio.engine
                inv=self.studio.model_inventory()
                require(inv[t['model']]['ok'] and inv['shared']['ok'],'缺少模型')
                path=e.render(dict(mode='design',model=t['model'],instruction='自然、清晰'),dict(text='你好。'),abort=lambda:t['cancel'] or self.studio.exit)
                if path.is_relative_to(e.out):path.unlink(missing_ok=True)
            else:
                with tempfile.TemporaryDirectory(dir=self.cache) as wd:
                    out=self.studio.process(None,t['doc'],Path(wd),lambda:t['cancel'])
                    if t['cancel']:raise InterruptedError()
                    path=self.cache/(t['id']+'.'+t['format'])
                    Path(out).replace(path)
                    t['output']=str(path)
        except InterruptedError:state='cancelled'
        except Exception:
            state='failed'
            error='合成失败，请检查引擎、模型与可用显存'
            if 'id' not in t:self.problem='预热或释放显存失败，请检查引擎状态'
        finally:
            if 'id' in t and self.studio.opts.get('unloadAfterTask'):
                self.studio.release_models()
            with self.lock:
                self.current=None
                self.studio.running=None
                if not t.get('free'):self.idle_since=time.monotonic()
                if 'id' in t:
                    if t['cancel']:state='cancelled'
                    self.finish(t,state,error)

    def status(self,details=False):
        with self.lock:
            current=self.current
            state=dict(on=bool(self.server),port=self.cfg['port'],error=self.problem,queued=self.waiting(),
                       warming=bool(self.warm or current and current.get('warm')),
                       active=(current or {}).get('name',''),loaded='' if self.studio.engine.lastmodel=='image' else self.studio.engine.lastmodel)
            if not details:return state
            db=self.studio.db
            today=time.localtime()
            start=time.mktime((*today[:3],0,0,0,0,0,-1))
            state['stats']=list(db.execute("""SELECT count(*),coalesce(sum(seconds),0),
                coalesce(avg(CASE WHEN state='done' THEN elapsed END),0) FROM speech_usage WHERE created>=?""",(start,)).fetchone())
            state['live']=[dict(self.public(t),app=t['name'],chars=t['chars'],created=t['created']) for t in self.tasks.values() if t['state'] not in END]
            state['recent']=[dict(row,file=self.tasks.get(row['ref'],{}).get('output',''))
                for row in db.execute('SELECT * FROM speech_usage ORDER BY rowid DESC LIMIT 60')]
            return state
