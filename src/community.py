"""Public voice sharing. Network calls are made by the desktop worker, never the local speech API."""
import base64, gzip, hashlib, io, json, secrets, threading, time, uuid, wave
from http.client import HTTPSConnection, HTTPException
from pathlib import Path

import numpy as np
import audio
from engine import APP, run
from qf_link import protect

HOST='sdohtyjtouosncrcriap.supabase.co'
PACKS='/rest/v1/qf_pilot_packs'
GATEWAY='/functions/v1/qf-community'
PORTRAIT='/rest/v1/rpc/qf_game_portrait?pack='
PAGE=500
LIMIT=2*1024*1024
GAMES=('鸣潮','崩坏：星穹铁道','绝区零','原神','蔚蓝档案')

def verify(clip,raw):
    if (not 0<len(raw)<=LIMIT or not raw.startswith(b'fLaC') or
        len(raw)!=clip['bytes'] or hashlib.sha256(raw).hexdigest()!=clip['sha256']):
        raise ValueError('音色文件校验失败，请刷新后重试')
    return raw

def encode(item):
    label=item['name'].strip()
    text=item['text'].strip()
    if not 1<=len(label)<=40 or not 1<=len(text)<=600:
        raise ValueError('样本名须为 1 至 40 个字，参考文本须为 1 至 600 个字')
    file=Path(item['file'])
    with wave.open(str(file),'rb') as f:
        if not .8<=f.getnframes()/f.getframerate()<=30:raise ValueError('每条样本限 0.8 至 30 秒')
    data=run([audio.FF,'-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',file,
              '-map_metadata','-1','-vn','-t','30','-ar','24000','-ac','1','-sample_fmt','s16',
              '-compression_level','8','-f','flac','pipe:1'],timeout=18)
    row=dict(id=str(uuid.uuid4()),label=label,transcript=text,sha256=hashlib.sha256(data).hexdigest(),bytes=len(data))
    return row,verify(row,data)

class Community:
    def __init__(self,studio):
        self.studio=studio
        self.accounts=studio.config.parent/'community-accounts.json'
        self.cache=studio.paths['cache']/'community'
        self.collection=studio.paths.get('voices',studio.config.parent/'voices')/'游戏原声'
        self.connections=threading.local()
        self.art={}
        self.key_file=studio.config.parent/'community-device.dpapi'
        self.token=''
        self.expires=0

    def reviewer(self):
        if not self.accounts.is_file():return None
        try:
            return next((a for a in json.loads(self.accounts.read_bytes()) if a.get('label')=='审核员'),None)
        except (OSError,ValueError,AttributeError,TypeError):return None

    def device(self,create=False):
        # Only posting needs a local claim. Neither browsing nor downloading creates an identity.
        if not self.key_file.exists():
            if not create:return None
            secret=secrets.token_hex(32)
            with self.key_file.open('x',encoding='ascii') as f:f.write(protect(secret))
            return secret
        try:return protect(self.key_file.read_text('ascii'),decrypt=True)
        except (OSError,ValueError):raise ValueError('此投稿凭据属于原 Windows 用户') from None

    def authorize_review(self):
        record=self.reviewer()
        if not record:raise ValueError('此设备没有审核权限')
        if self.token and time.monotonic()<self.expires:return
        result=self.request('POST','/auth/v1/token?grant_type=password',
            dict(email=record['email'],password=protect(record['password'],decrypt=True)))
        token=result['access_token']
        member=self.request('GET','/rest/v1/qf_pilot_members?select=permission',token=token)
        if member!=[{'permission':'reviewer'}]:raise ValueError('该账号无权审核')
        self.token=token
        self.expires=time.monotonic()+int(result['expires_in'])-90

    def request(self,method,path,body=None,*,binary=False,token=''):
        config=json.loads((APP/'community.json').read_bytes())
        if config['url'].rstrip('/')!='https://'+HOST or not config['publishable'].startswith('sb_publishable_'):
            raise ValueError('社区项目配置不匹配')
        headers={'apikey':config['publishable']}
        # PostgREST represents bytea as a JSON string with a hex prefix.
        limit=6000005 if path.startswith(PORTRAIT) else LIMIT
        if not binary:headers['Accept-Encoding']='gzip'
        if not hasattr(self.connections,'http'):
            self.connections.http=HTTPSConnection(HOST,timeout=15)
        connection=self.connections.http
        if token:headers['Authorization']='Bearer '+token
        if body is not None:
            headers['Content-Type']='application/json'
            body=json.dumps(body,ensure_ascii=False).encode('utf8')
        for attempt in range(2):
            try:
                connection.request(method,path,body=body,headers=headers)
                response=connection.getresponse()
                data=response.read(limit+1)
                status=response.status
                if len(data)<=limit and response.getheader('Content-Encoding')=='gzip':
                    with gzip.GzipFile(fileobj=io.BytesIO(data)) as stream:data=stream.read(limit+1)
                if len(data)>limit:
                    connection.close()
                    raise ValueError('云端文件超出大小限制')
                if status>=500 and (method=='GET' or binary) and not attempt:continue
                break
            except (HTTPException,OSError,EOFError):
                connection.close()
                if not attempt and (method=='GET' or binary):continue
                raise ValueError('社区连接中断，请检查网络后刷新。已入库音色仍可离线使用。') from None
        if not 200<=status<300:
            if status==429:raise ValueError('社区当前访问或投稿已达上限，请稍后再试')
            if status==401:
                if token:self.expires=0
                raise ValueError('社区暂时无法验证请求，请刷新后重试')
            if status in (403,404):raise ValueError('无权访问或该音色已下架，请刷新列表')
            raise ValueError(f'社区请求失败（{status}），请刷新后再试')
        if binary:return data
        return json.loads(data) if data else None

    def collection_file(self,name,extensions):
        path=(self.collection/name).resolve()
        if not path.is_relative_to(self.collection.resolve()) or path.suffix.lower() not in extensions:
            raise ValueError('本机素材路径无效')
        return path

    def portraits(self,roles):
        # Never accept an image URL or a file path from a submission.
        try:images=json.loads((self.collection/'portraits.json').read_bytes())
        except (OSError,ValueError):return
        for role in roles:
            if role.get('avatar'):continue
            game=role.get('game_name',role.get('group',''))
            if game not in GAMES:continue
            title=role.get('role_name') or role.get('name','').removeprefix(game+'_')
            try:
                name=images.get(game,{}).get(title)
                if name:role['avatar']=str(self.collection_file(name,('.png','.jpg','.jpeg','.webp')))
            except (AttributeError,ValueError,OSError,TypeError):continue

    def portrait(self,pid,keep=False):
        pid=str(uuid.UUID(pid))
        art=self.art.get(pid)
        if not art or art.get('ext') not in ('jpeg','webp','png') or not 0<art['nbytes']<=3000000:
            raise ValueError('角色头像不可用')
        filename=pid+'.'+art['ext']
        cache=self.cache/'portraits'/filename
        dest=self.studio.paths['voices']/'社区头像'/filename if keep else cache
        def valid(raw):
            return len(raw)==art['nbytes'] and hashlib.sha256(raw).hexdigest()==art['sha256']
        for path in (dest,cache) if keep else (cache,):
            if path.is_file() and path.stat().st_size==art['nbytes']:
                data=path.read_bytes()
                if valid(data):
                    if path==dest:return str(dest)
                    break
        else:
            packet=self.request('GET',PORTRAIT+pid)
            if not isinstance(packet,str) or not packet.startswith('\\x') or len(packet)!=2+2*art['nbytes']:
                raise ValueError('角色头像不可用，请刷新后重试')
            data=bytes.fromhex(packet[2:])
            if not valid(data):raise ValueError('角色头像校验失败，请刷新后重试')
        dest.parent.mkdir(exist_ok=True,parents=True)
        tmp=dest.with_suffix('.'+uuid.uuid4().hex+'.part')
        try:
            tmp.write_bytes(data)
            tmp.replace(dest)
        finally:tmp.unlink(missing_ok=True)
        return str(dest)

    def packs(self,scope='discover',pid=None):
        if pid:pid=str(uuid.UUID(pid))
        if scope=='local':
            rows=json.loads((self.collection/'index.json').read_bytes())
            for p in rows:
                p['state']='local'
        elif scope=='posts':
            device=self.device()
            rows=self.request('POST',GATEWAY,dict(op='mine',device=device)) if device else []
        else:
            query='?select=id,role_name,author_name,game_name,version,state,created_at,allow_guests,samples:qf_pilot_samples(id,label,transcript,sha256,bytes)'
            if scope=='discover':query+=',art:qf_game_art(kind,ext,sha256,nbytes)'
            query+='&order=created_at.desc,id.asc&samples.order=label.asc'
            token=''
            if scope=='review':
                self.authorize_review()
                token=self.token
                query+='&state=eq.pending'
            else:query+='&state=eq.approved&allow_guests=is.true'
            if pid:query+='&id=eq.'+pid
            rows=[]
            while True:
                page=self.request('GET',PACKS+query+f'&limit={PAGE}&offset={len(rows)}',token=token)
                rows.extend(page)
                if pid or len(page)<PAGE:break
            rows=list({p['id']:p for p in rows}.values())
        rows=[p for p in rows if (not pid or p['id']==pid) and p['samples'] and
              (scope in ('posts','review','local') or (p['state']=='approved' and p.get('allow_guests') is True))]
        if scope=='discover':
            if not pid:self.art={p['id']:p['art'] for p in rows if p.get('art')}
            for p in rows:
                if p.get('art'):
                    self.art[p['id']]=p['art']
                    p['kind']=p['art']['kind']
            rows.sort(key=lambda p:(bool(p.get('art')),p.get('kind')=='story'))
        for p in rows:p.pop('avatar',None)
        self.portraits(rows)
        return rows

    def fetch(self,clip,scope='discover'):
        # Recheck the pack's visibility before each call, including cache hits.
        sid=str(uuid.UUID(clip['id']))
        if scope=='local':
            path=self.collection_file(clip['file'],('.flac',))
            if not path.is_file() or path.stat().st_size>LIMIT:raise ValueError('本机音频缺失或过大')
            verify(clip,path.read_bytes())
            return path
        path=self.cache/scope/(sid+'.flac')
        if path.is_file() and path.stat().st_size<=LIMIT:
            try:
                verify(clip,path.read_bytes())
                return path
            except ValueError:pass
        if scope=='review':
            self.authorize_review()
            data=self.request('POST','/functions/v1/qf-audio?sample='+sid,binary=True,token=self.token)
        else:
            body=dict(op='audio',sample=sid)
            if scope=='posts':body['device']=self.device()
            data=self.request('POST',GATEWAY,body,binary=True)
        verify(clip,data)
        path.parent.mkdir(exist_ok=True,parents=True)
        tmp=path.with_suffix('.part')
        try:
            tmp.write_bytes(data)
            tmp.replace(path)
        finally:tmp.unlink(missing_ok=True)
        return path

    def publish(self,args):
        ids=args.get('ids',[])
        if args.get('consent') is not True:
            raise ValueError('投稿前请确认有权公开分享录音和文本')
        if not 1<=len(ids)<=3 or len(set(ids))!=len(ids):raise ValueError('请选择一至三条样本')
        game=args.get('game','')
        if game not in ('',*GAMES):raise ValueError('请选择有效的游戏分组')
        title=args['title'].strip()
        author=args.get('author','').strip() or '匿名作者'
        if not 1<=len(title)<=40 or not 1<=len(author)<=40:raise ValueError('角色名与作者署名须为 1 至 40 个字')
        with self.studio.lock:
            selected=[s.copy() for s in self.studio.lib['samples'] if s['id'] in ids]
        if (len(selected)!=len(ids) or len({s['role'] for s in selected})!=1 or
            any(s.get('community_sample') or s.get('pilot_sample') for s in selected)):
            raise ValueError('请选择同一角色的本地原创样本')
        clips=[encode(s) for s in selected]
        if len({s['label'] for s,_ in clips})!=len(clips):raise ValueError('同一包内的样本名称不能重复')
        payload=[dict(label=s['label'],transcript=s['transcript'],audio=base64.b64encode(raw).decode('ascii')) for s,raw in clips]
        return self.request('POST',GATEWAY,dict(op='submit',device=self.device(create=True),title=title,author=author,
                                              game=game,consent=True,clips=payload))

    def call(self,a):
        op=a['op']
        if op=='status':return dict(canReview=bool(self.reviewer()),games=GAMES,hasLocal=(self.collection/'index.json').is_file())
        if op=='submit':return self.publish(a)
        scope=a.get('scope','discover')
        if scope not in ('discover','review','posts','local'):raise ValueError('未知社区页面')
        if op=='portrait' and scope=='discover':return self.portrait(a['pack'])
        if op=='list':return self.packs(scope)
        if op not in ('approve','withdraw','forget','play','download'):raise ValueError('未知社区操作')
        if op=='forget' and scope!='posts':raise ValueError('只能删除本机已撤回的投稿记录')
        if op=='approve' and scope!='review':raise ValueError('无权审核该投稿')
        if op=='withdraw' and scope not in ('review','posts'):raise ValueError('无权撤回该投稿')
        rows=self.packs(scope,a['pack'])
        if len(rows)!=1:raise ValueError('音色已下架或没有访问权限')
        pack=rows[0]
        state=pack['state']
        if op=='forget':
            if state!='withdrawn':raise ValueError('请先撤回该投稿')
            return self.request('POST',GATEWAY,dict(op='forget',device=self.device(),pack=pack['id']))
        if state not in ('pending','approved') and not (scope=='local' and state=='local'):raise ValueError('该作品已下架')
        if op=='withdraw' and scope=='posts':
            return self.request('POST',GATEWAY,dict(op='withdraw',device=self.device(),pack=pack['id']))
        if op in ('approve','withdraw'):
            if scope!='review' or state!='pending':raise ValueError('该投稿不在待审列表')
            if op=='approve':
                for clip in pack['samples']:decode(self.fetch(clip,'review'))
            return self.request('POST','/rest/v1/rpc/qf_pilot_move',
                dict(pack=pack['id'],destination='approved' if op=='approve' else 'withdrawn'),token=self.token)
        clips=[s for s in pack['samples'] if not a.get('sample') or s['id']==a['sample']]
        if not clips or len(clips)>3:raise ValueError('样本不可用，请刷新')
        if op=='play' and len(clips)==1:
            path=self.fetch(clips[0],scope)
            decode(path)
            return str(path)
        if op=='download' and (scope=='local' or (state=='approved' and scope=='discover')):
            files=[(c,decode(self.fetch(c,scope))) for c in clips]
            if scope=='discover' and pack.get('art') and not pack.get('avatar'):
                pack['avatar']=self.portrait(pack['id'],keep=True)
            return self.studio.import_community(pack,files)
        raise ValueError('无法执行此社区操作')

def decode(path):
    # Limit decoded duration and force a single FLAC stream before letting the player open it.
    raw=run([audio.FF,'-nostdin','-v','error','-xerror','-protocol_whitelist','file,pipe','-f','flac','-i',path,
             '-vn','-t','30.1','-ar','24000','-ac','1','-f','f32le','pipe:1'],timeout=15)
    if not 19200*4<=len(raw)<=720000*4:raise ValueError('云端样本须为 0.8 至 30 秒')
    return np.nan_to_num(np.frombuffer(raw,dtype='<f4'))
