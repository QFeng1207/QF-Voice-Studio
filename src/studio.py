import csv, sqlite3, copy, datetime, logging, threading, traceback, zipfile, sys, re, os, json, uuid, shutil, time
from pathlib import Path
import psutil
import audio,assets
from engine import Engine,APP,run,gpu,NODES
from speech_api import SpeechService
from community import Community, GAMES
from image_editor import ImageEditor

def uid():return uuid.uuid4().hex
def dump(x):return json.dumps(x,ensure_ascii=False,allow_nan=False)
def write(p,obj):
    p.parent.mkdir(exist_ok=True,parents=True)
    tmp=p.with_name(uid()+'.tmp')
    tmp.write_text(dump(obj),encoding='utf-8')
    tmp.replace(p)
def read(p,default=None):
    return json.loads(p.read_bytes()) if p.is_file() else default
def background(fn,*args):threading.Thread(target=fn,args=args,daemon=True).start()
def timestamp():return time.strftime('%Y-%m-%d %H:%M:%S')
def textfile(p):
    raw=p.read_bytes()
    if len(raw)>10**7:raise ValueError('文本文件过大')
    for codec in ('utf-8-sig','gb18030','utf-16'):
        try:return raw.decode(codec)
        except UnicodeError:pass
    raise ValueError('请将文本另存为 UTF-8')
def needed(doc,i):
    return doc.get('redo') is None or i in doc['redo']
HISTORY="state IN ('done','failed','cancelled')"
def history_filter(category):
    if category=='all':return HISTORY
    if category=='image':return HISTORY+" AND mode='image'"
    if category=='audio':return HISTORY+" AND mode IS NOT 'image'"
    raise ValueError('无效的历史记录分类')

def role_names(lib):
    # Preserve exact matches, and only accept unambiguous short names.
    names={r['name']:r.get('default','') for r in lib['roles']}
    aliases={}
    for r in lib['roles']:
        short=re.sub('^'+re.escape(r['group'])+r'[\s_-]+','',r['name'])
        if short and short not in names:
            aliases[short]='' if short in aliases else r.get('default','')
    return {**aliases,**names}
def sample(row,doc,lib):
    if row.get('role') and not row.get('voice') and not row.get('inherited'):return None
    vid=row.get('voice') or doc.get('voice')
    if row.get('sample',{}).get('id')==vid and row.get('sample'):return row['sample']
    if doc.get('reference',{}).get('id')==vid and vid:return doc['reference']
    return next((s for s in lib['samples'] if s['id']==vid),None)
def file_links(doc):
    if doc.get('reference'):yield doc['reference'],'file'
    for r in doc['rows']:
        if r.get('audio'):yield r,'audio'
        if r.get('sample'):yield r['sample'],'file'
def open_project(path,projects):
    if path.suffix.lower()=='.qfvz':
        with zipfile.ZipFile(path) as z:
            doc=json.loads(z.read('project.json'))
            dest=projects/uid()
            dest.mkdir()
            for obj,k in file_links(doc):
                name=obj[k]
                if not re.fullmatch(r'[a-f0-9]{32}\.(wav|mp3|flac|ogg|m4a|aac|opus)',name):raise ValueError('便携工程引用无效')
                if not (dest/name).exists():
                    if z.getinfo(name).file_size>min(shutil.disk_usage(dest).free,2**31):raise ValueError('素材过大')
                    z.extract(name,dest)
                obj[k]=str(dest/name)
    else:
        if path.suffix.lower() not in ('.qfv','.json'):raise ValueError('请选择配音工程')
        doc=read(path)
    if not doc or doc.get('mode') not in audio.NAMES or not isinstance(doc.get('rows'),list):raise ValueError('工程丢失或格式错误')
    doc['missing']=[o[k] for o,k in file_links(doc) if not Path(o[k]).is_file()]
    return doc
def bundle(path,doc):
    files={}
    # Each reference gets its own path field even when several lines use one sample.
    obj=json.loads(dump(doc))
    temp=path.with_name(uid()+'.tmp')
    try:
        with zipfile.ZipFile(temp,'w',zipfile.ZIP_DEFLATED) as z:
            for item,key in file_links(obj):
                p=Path(item[key])
                if p.suffix.lower() not in ('.wav','.mp3','.flac','.m4a','.ogg','.aac','.opus'):raise ValueError('不支持该素材')
                if p not in files:
                    files[p]=uid()+p.suffix.lower()
                    z.write(p,files[p])
                item[key]=files[p]
            for key in ('result','missing','files','path','redo'):obj.pop(key,None)
            z.writestr('project.json',dump(obj))
        temp.replace(path)
    finally:temp.unlink(missing_ok=True)

class Studio:
    def __init__(self,config,check_updates=False):
        self.config=Path(config)
        self.opts=read(self.config,{})
        self.data=Path(self.opts.get('root',self.config.parent/'QF Voice Studio Data')).resolve()
        hint=APP/'local-models.path'
        if not self.opts and hint.is_file():
            candidate=Path(hint.read_text(encoding='utf-8-sig').strip())
            if candidate.is_dir():self.opts['models']=str(candidate)
        self.opts.setdefault('githubAuth',False)
        self.paths={k:Path(self.opts.get(k,self.data/k)).resolve() for k in 'models voices projects outputs presets workflows database cache logs backups'.split()}
        for k,p in self.paths.items():
            if k!='models' or not p.exists():p.mkdir(exist_ok=True,parents=True)
        self.log=self.paths['logs']/'studio.log'
        logging.basicConfig(filename=self.log,encoding='utf8',level=logging.INFO,format='%(asctime)s %(message)s',force=True)
        self.library=self.paths['voices']/'library.json'
        self.lib=read(self.library,dict(groups=['未分组'],roles=[],samples=[]))
        self.presets=self.paths['presets']/'presets.json'
        self.casts=self.paths['presets']/'voice-casts.json'
        self.transfer=assets.Transfer()
        self.updater=assets.Transfer()
        self.statusmsg=''
        self.release={}
        self.meter={}
        self.exit=False
        self.lock=threading.RLock()
        self.wake=threading.Event()
        self.db=sqlite3.connect(self.paths['database']/'studio.db',check_same_thread=False,isolation_level=None,timeout=15)
        self.db.row_factory=sqlite3.Row
        self.db.executescript("""PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY,state TEXT,rank INTEGER,stamp TEXT,name TEXT,mode TEXT,done INTEGER,total INTEGER,doc TEXT,output TEXT DEFAULT '',error TEXT DEFAULT '',started REAL DEFAULT 0,elapsed REAL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS projects(path TEXT PRIMARY KEY,stamp REAL);
        CREATE TABLE IF NOT EXISTS job_sequence(last_id INTEGER NOT NULL);
        INSERT INTO job_sequence SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM job_sequence);
        UPDATE job_sequence SET last_id=max(last_id,(SELECT coalesce(max(id),0) FROM jobs));
        UPDATE jobs SET state='interrupted' WHERE state IN ('working','queued','pausing');
        UPDATE jobs SET state='cancelled' WHERE state='cancelling';""")
        self.running=None
        self.idle_since=0
        self.release_error=''
        self.ctrl=''
        self.engine=Engine(self.data,self.paths['models'],port=self.opts.get('port',0),paths=self.paths)
        self.templates=self.paths['workflows']/'default/workflows'
        self.templates.mkdir(parents=True,exist_ok=True)
        for p in (APP/'templates').glob('*.json'):
            if not (self.templates/p.name).exists():shutil.copyfile(p,self.templates/p.name)
        self.speech=SpeechService(self,read,write)
        self.community=Community(self)
        self.images=ImageEditor(self,read,write)
        self.community.portraits(self.lib['roles'])
        self.worker_thread=threading.Thread(target=self.worker,daemon=True)
        self.worker_thread.start()
        background(self.monitor)
        if check_updates and self.opts.get('updates','download')!='manual':self.release_check()
        if self.opts.get('setup') and self.opts.get('boot','auto')=='auto' and self.engine.py.exists():background(self.boot)
    def release_check(self):
        if self.updater.info['busy']:raise ValueError('正在检查或下载更新')
        self.release={}
        self.updater.launch(self.fetch_update,True)
    def fetch_update(self,check):
        self.updater.progress('正在检查新版本',0)
        token=assets.github_token(self.opts.get('githubAuth',False))
        if check:
            self.release=assets.latest(token)
            if not self.release['new']:return '当前已是最新版本'
        asset=self.release.get('asset')
        if not asset or not self.release.get('new'):raise ValueError('新版缺少可验证的轻量安装包')
        cache=self.paths['cache']
        if assets.valid(cache/asset['name'],asset):self.release['ready']=True
        elif check and self.opts.get('updates','download')!='download':return '发现新版本 '+self.release['version']
        else:
            self.updater.update(asset,cache,token)
            self.release['ready']=True
        return '新版 '+self.release['version']+' 已通过 SHA-256 校验，可以安装'
    def update_status(self):
        return dict(self.updater.info,version=self.release.get('version'),new=self.release.get('new',False),
                    ready=self.release.get('ready',False),notes=self.release.get('notes',''),
                    size=self.release.get('asset',{}).get('bytes',0),installed=(APP/'qf-install.json').is_file())
    def checked_installer(self):
        if self.updater.info['busy'] or not self.release.get('new') or not self.release.get('ready'):
            raise ValueError('请先完成更新检查和下载')
        asset=self.release['asset']
        target=self.paths['cache']/asset['name']
        if not assets.valid(target,asset):
            self.release.pop('ready',None)
            raise ValueError('安装包校验失败，请重新下载')
        return dict(path=str(target),sha=asset['sha'],version=self.release['version'])
    def monitor(self):
        while not self.exit:
            memory=psutil.virtual_memory()
            self.meter=dict(cpu=psutil.cpu_percent(),ram=memory.percent,ramUsed=memory.total-memory.available,
                            ramTotal=memory.total,gpu=gpu(),stamp=time.monotonic())
            time.sleep(4)
    def boot(self):
        try:self.engine.start()
        except Exception as e:
            self.statusmsg=str(e)
            logging.exception('引擎启动失败')
    def close(self):
        if self.exit:return
        self.exit=True
        self.transfer.stop.set()
        self.updater.stop.set()
        self.speech.stop()
        self.engine.closed=True
        self.wake.set()
        self.engine.stop()
        self.worker_thread.join(timeout=1.5)
        if not self.worker_thread.is_alive():
            self.speech.cleanup(True)
            self.db.close()
    def configinfo(self):
        return dict(opts=dict(self.opts,root=str(self.data)),paths={k:str(v) for k,v in self.paths.items()},lib=self.lib,presets=read(self.presets,{}),casts=read(self.casts,{}),
            recent=[dict(row) for row in self.db.execute('SELECT * FROM projects ORDER BY stamp DESC LIMIT 12')],
            recovery=[str(f) for f in sorted(self.paths['backups'].glob('auto-*.qfv'),reverse=True)][:self.opts.get('backupCount',10)],
            templates=[f.name for f in (APP/'templates').glob('*.json')],version=assets.BUILD.get('display',assets.VERSION),repo=assets.REPO,
            runtimeVersion=assets.RUNTIME.get('release',assets.VERSION),runtimeBytes=assets.RUNTIME['bytes'])
    def model_inventory(self):
        return assets.inventory(self.paths['models'],self.transfer.damaged)
    def status(self,history=250,service=False,category='all'):
        where=history_filter(category)
        count,images=self.db.execute(f"SELECT count(*),count(*) FILTER (WHERE mode='image') FROM jobs WHERE {HISTORY}").fetchone()
        # Keep recent completions visible to the editor and transcription listeners across filters.
        recent=f'OR id IN (SELECT id FROM jobs WHERE {HISTORY} ORDER BY id DESC LIMIT 250)' if category!='all' else ''
        jobs=[dict(r) for r in self.db.execute(f"""SELECT id,state,stamp,name,mode,done,total,output,error,started,elapsed FROM jobs
        WHERE NOT ({HISTORY}) OR id IN (SELECT id FROM jobs WHERE {where} ORDER BY id DESC LIMIT ?) {recent}
        ORDER BY CASE WHEN state IN ('working','pausing','cancelling') THEN 0 WHEN state='queued' THEN 1 WHEN state IN ('paused','interrupted') THEN 2 ELSE 3 END,
        CASE WHEN state='queued' THEN rank ELSE -id END""",(max(1,int(history)),))]
        return dict(jobs=jobs,historyCount=count,historyCounts=dict(all=count,audio=count-images,image=images),
            service=self.speech.status(service),engine=self.engine.status(),url=self.engine.url,runtime=self.engine.py.exists(),models=self.model_inventory(),
            transfer=self.transfer.info,update=self.update_status(),msg=self.statusmsg,meter=self.meter,free=shutil.disk_usage(self.paths['models']).free,active=self.running,
            releaseError=self.release_error,loadedModel=self.engine.lastmodel)
    def clear_history(self,ids,category='all'):
        if not isinstance(ids,list) or any(type(i)!=int or i<1 for i in ids):raise ValueError('历史记录编号无效')
        with self.lock:
            # Retried tasks may have left history while the dialog was open.
            return self.db.execute(f'DELETE FROM jobs WHERE {history_filter(category)} AND id IN (SELECT value FROM json_each(?))',(dump(ids),)).rowcount
    def snapshot(self,ref):
        role=next((r for r in self.lib['roles'] if r['id']==ref['role']),None)
        # Keep archived recordings independent, but save the latest name of a linked sample.
        ref=next((s for s in self.lib['samples'] if s['id']==ref['id'] and s['file']==ref['file'] and s['text']==ref['text']),ref)
        return dict(ref,roleName=role['name'],groupName=role['group']) if role else dict(ref)
    def save(self,doc,path='',portable=False,auto=False):
        if doc['mode']!='design' and doc.get('voice'):
            ref=sample({},doc,self.lib)
            if ref:doc['reference']=self.snapshot(ref)
        if portable and not doc['rows'] and doc.get('text','').strip():
            doc['rows']=audio.parse(doc,role_names(self.lib))
        for r in doc['rows']:
            s=sample(r,doc,self.lib)
            if s:r['sample']=self.snapshot(s)
        if auto:
            dest=self.paths['backups']/('auto-'+str(time.time_ns())+'.qfv')
            write(dest,doc)
            for old in sorted(dest.parent.glob('auto-*.qfv'),reverse=True)[self.opts.get('backupCount',10):]:
                if re.fullmatch(r'auto-\d{17,21}\.qfv',old.name):old.unlink()
            return str(dest)
        suffix='.qfvz' if portable else '.qfv'
        dest=Path(path) if path else audio.unique(self.paths['projects']/(audio.clean(doc['name'])+suffix))
        if dest.suffix.lower()!=suffix:raise ValueError('文件扩展名应为 '+suffix)
        if portable:bundle(dest,doc)
        else:write(dest,doc)
        self.db.execute('INSERT OR REPLACE INTO projects VALUES (?,?)',(str(dest),time.time()))
        return str(dest)
    def scan(self,folder,apply=False):
        paths=sorted(p for p in Path(folder).iterdir() if p.is_file() and p.suffix.lower() in ('.wav','.mp3','.m4a','.flac','.ogg'))
        names={s['name'] for s in self.lib['samples']}
        report=[]
        for p in paths:
            tx=p.with_suffix('.txt')
            reason='同名，跳过' if p.stem in names else ('就绪' if tx.is_file() else '缺少转录')
            if apply and reason!='同名，跳过':
                try:
                    self.add(str(p),p.stem,textfile(tx).strip() if tx.exists() else '',p.stem)
                    reason='已导入' if tx.is_file() else '已导入，待转录'
                except Exception as e:reason=str(e)
            names.add(p.stem)
            report.append([p.name,reason])
        return report
    def add(self,file,name,text,role,group='未分组',avatar=''):
        p=Path(file)
        if not role.strip() or not name.strip():raise ValueError('请填写角色名和样本名')
        if not p.is_file():raise ValueError('请选择音频文件')
        dest=self.paths['voices']/(uid()+'.wav')
        audio.wavefile(dest,audio.read_audio(p))
        roledata=next((r for r in self.lib['roles'] if r['name']==role),None)
        ident=uid()
        if not roledata:
            roledata=dict(id=uid(),name=role,group=group,default=ident,fav=False,avatar=avatar,note='')
            self.lib['roles'].append(roledata)
        if not roledata.get('default'):roledata['default']=ident
        if group not in self.lib['groups']:self.lib['groups'].append(group)
        item=dict(id=ident,role=roledata['id'],name=name,text=text,file=str(dest),time=timestamp(),size=dest.stat().st_size,used=0)
        self.lib['samples'].append(item)
        write(self.library,self.lib)
        if not text and self.opts.get('autoASR',True) and not self.needs_start() and self.model_inventory()['asr']['ok'] and self.engine.py.exists():
            self.transcribe(ident)
        return item
    def import_community(self,pack,files):
        # Commit the entire set at once. Never overwrite the default of an existing character.
        with self.lock:
            if self.exit:raise ValueError('工作室正在关闭')
            lib=copy.deepcopy(self.lib)
            role=next((r for r in lib['roles'] if r.get('community_id')==pack['id']),None)
            if not role:
                names={r['name'] for r in lib['roles']}
                name=pack['role_name']
                if name in names:
                    base=name+' · '+pack['author_name']
                    name=base
                    i=2
                    while name in names:
                        name=base+' '+str(i)
                        i+=1
                game=pack.get('game_name','')
                if game not in ('',*GAMES):raise ValueError('未知游戏分组，请更新客户端')
                role=dict(id=uid(),name=name,group=game or '社区下载',default='',fav=False,avatar=pack.get('avatar',''),
                          note=pack['author_name']+(' · 仅个人非商用' if pack['state']=='local' else ' · 社区音色'),community_id=pack['id'],
                          community_game=game,community_author=pack['author_name'])
                lib['roles'].append(role)
                if role['group'] not in lib['groups']:lib['groups'].append(role['group'])
            created=[]
            try:
                for clip,pcm in files:
                    sample=next((s for s in lib['samples'] if s.get('community_sample')==clip['id'] and s['role']==role['id']),None)
                    if sample and Path(sample['file']).is_file():continue
                    path=self.paths['voices']/(uid()+'.wav')
                    created.append(path)
                    audio.wavefile(path,pcm)
                    if not sample:
                        sample=dict(id=uid(),role=role['id'],name=clip['label'],text=clip['transcript'],
                                    time=timestamp(),used=0,community_sample=clip['id'])
                        lib['samples'].append(sample)
                    sample.update(file=str(path),size=path.stat().st_size)
                    if not role.get('default'):role['default']=sample['id']
                if created:
                    write(self.library,lib)
                    self.lib=lib
            except Exception:
                for p in created:p.unlink(missing_ok=True)
                raise
            return dict(name=role['name'],added=len(created))
    def edit_sample(self,id,name=None,text=None,file='',default=False,remove=False,tags=None):
        with self.lock:
            lib=copy.deepcopy(self.lib)
            item=next((s for s in lib['samples'] if s['id']==id),None)
            if not item:raise ValueError('样本已移除，请刷新音色库')
            role=next(r for r in lib['roles'] if r['id']==item['role'])
            if remove:
                lib['samples'].remove(item)
                if role.get('default')==id:
                    role['default']=next((s['id'] for s in lib['samples'] if s['role']==role['id']),'')
            else:
                if name is not None:
                    name=name.strip()
                    if not name:raise ValueError('请填写样本名')
                    if name!=item['name']:
                        original=item.setdefault('originalName',item['name'])
                        if name!=original and len(name)>80:raise ValueError('参考音色名称最多 80 个字')
                        item['name']=name
                        item['customName']=name!=original
                if file:
                    # Queued jobs and saved projects keep their original recordings.
                    dest=self.paths['voices']/(uid()+'.wav')
                    audio.wavefile(dest,audio.read_audio(file))
                    item.update(file=str(dest),size=dest.stat().st_size,time=timestamp(),text='')
                if text is not None:item['text']=text.strip()
                if tags is not None:item['tags']=list(dict.fromkeys(t.strip() for t in tags if t.strip()))
                if default:role['default']=id
            write(self.library,lib)
            self.lib=lib
            return lib
    def needs_start(self):
        return self.opts.get('boot')=='manual' and self.engine.status()!='已就绪'
    def transcribe(self,ident):
        return self.submit(dict(name='转录音色',mode='asr',rows=[dict(voice=ident,text='转录')]))
    def submit(self,doc,priority=False):
        if self.needs_start():raise ValueError('已设置手动启动，请先在引擎页启动 ComfyUI')
        if doc.get('mode') not in audio.NAMES:raise ValueError('请选择配音类型')
        rows=doc['rows']
        if not rows:raise ValueError('请添加台词')
        inv=self.model_inventory()
        asr=doc['mode']=='asr'
        single=doc['mode']=='srt' and doc.get('routing')=='single'
        if not self.engine.py.is_file():raise ValueError('请在设置中安装运行环境')
        if self.transfer.info['busy']:raise ValueError('请等待文件校验或修复完成')
        if not all(inv[k]['ok'] for k in (['asr'] if asr else [doc['model'],'shared'])):raise ValueError('模型不完整，请打开设置中的模型向导')
        if not asr and doc['mode']!='design' and doc.get('voice'):
            default=sample({},doc,self.lib)
            if default:doc['reference']=self.snapshot(default)
        for i,r in enumerate(rows):
            if not r.get('text','').strip():raise ValueError(f'第 {i+1} 句没有台词')
            if doc['mode']=='srt' and not 0<=float(r['start'])<float(r['end']):raise ValueError(f'第 {i+1} 条字幕的时间范围无效')
            if not needed(doc,i):
                if not Path(r.get('audio','')).is_file():raise ValueError('存在尚未生成的片段，请先生成整段')
                continue
            r.pop('audio',None)
            if doc['mode']!='design':
                if not single and r.get('role') and not r.get('voice'):raise ValueError(f'请为第 {i+1} 句的角色分配音色')
                ref=sample({} if single else r,doc,self.lib)
                if not ref or not Path(ref['file']).is_file():raise ValueError(f'第 {i+1} 句缺少音色，请选择或重新关联样本')
                if not asr and not ref['text'].strip():raise ValueError(f'第 {i+1} 句的音色缺少转录，请先转录或手填')
                ref['used']=time.time()
                current=next((s for s in self.lib['samples'] if s['id']==ref['id'] and s['file']==ref['file']),None)
                if current:current['used']=ref['used']
                if not single:r['sample']=self.snapshot(ref)
                if not r.get('role'):
                    r['inherited']=True
                    r['role']=next((role['name'] for role in self.lib['roles'] if role['id']==ref['role']),'旁白')
        count=sum(needed(doc,i) for i in range(len(rows)))
        if not count:raise ValueError('没有待重做的句子')
        doc['completed']=[]
        return self.enqueue(doc,count,priority)
    def enqueue(self,doc,count,priority=False):
        with self.lock:
            if doc['mode']!='image':write(self.library,self.lib)
            rank=self.db.execute('SELECT '+('min' if priority else 'max')+'(rank) FROM jobs WHERE state="queued"').fetchone()[0] or 0
            serial=self.db.execute('UPDATE job_sequence SET last_id=last_id+1 RETURNING last_id').fetchone()[0]
            c=self.db.execute("INSERT INTO jobs(id,state,rank,stamp,name,mode,done,total,doc) VALUES(?,'queued',?,?,?,?,0,?,?)",
                (serial,rank+(-1 if priority else 1),timestamp(),doc['name'],doc['mode'],count,dump(doc)))
            self.wake.set()
            return c.lastrowid
    def getjob(self,id):
        j=self.db.execute('SELECT * FROM jobs WHERE id=?',(id,)).fetchone()
        if not j:raise ValueError('任务不存在')
        return j
    def remove_image_version(self,project,version,job=None):
        with self.lock:
            if job is None:
                # A version can outlive its queue history.
                job=self.db.execute("""SELECT id,state,output FROM jobs WHERE mode='image'
                    AND json_extract(doc,'$.project')=? AND json_extract(doc,'$.version')=?""",
                    (project,version)).fetchone()
            if job and job['state']!='done':raise ValueError('请等图片生成完成后再删除')
            used=self.db.execute(f"""SELECT id FROM jobs WHERE mode='image' AND NOT ({HISTORY})
                AND json_extract(doc,'$.project')=? AND json_extract(doc,'$.settings.base')=? LIMIT 1""",
                (project,version)).fetchone()
            if used:raise ValueError(f"任务 #{used['id']} 正在使用这张底图，请等任务完成或取消后再删除")
            reset=self.images.remove_output(project,version,job)
            if job:self.db.execute("UPDATE jobs SET output='' WHERE id=?",(job['id'],))
            return reset
    def action(self,id,op,before=None):
        with self.lock:
            job=self.getjob(id)
            state=job['state']
            if id==self.running:
                if op not in ('cancel','pause') or state=='cancelling':return
                self.ctrl=op
                self.db.execute('UPDATE jobs SET state=? WHERE id=?',('pausing' if op=='pause' else 'cancelling',id))
            elif op in ('resume','retry') and state in ('interrupted','paused','failed','cancelled'):
                if self.needs_start():raise ValueError('已设置手动启动，请先在引擎页启动 ComfyUI')
                self.db.execute("UPDATE jobs SET state='queued',error='' WHERE id=?",(id,))
                self.wake.set()
            elif op in ('cancel','pause') and state in ('queued','interrupted','paused'):
                self.db.execute('UPDATE jobs SET state=? WHERE id=?',('paused' if op=='pause' else 'cancelled',id))
            elif op in ('first','move') and state=='queued':
                ids=[r[0] for r in self.db.execute("SELECT id FROM jobs WHERE state='queued' ORDER BY rank,id")]
                ids.remove(id)
                ids.insert(ids.index(before) if before in ids else 0,id)
                self.db.executemany('UPDATE jobs SET rank=? WHERE id=?',enumerate(ids))
            elif op=='forget' and state in ('done','failed','cancelled'):
                self.db.execute('DELETE FROM jobs WHERE id=?',(id,))
            elif op=='removeOutput' and state=='done' and job['output']:
                if job['mode']=='image':
                    doc=json.loads(job['doc'])
                    return self.remove_image_version(doc['project'],doc['version'],job)
                p=Path(job['output'])
                if p.is_file() and p.suffix.lower() in ('.wav','.flac','.mp3') and p.resolve().is_relative_to(self.paths['outputs']):
                    p.unlink()
                    self.db.execute("UPDATE jobs SET output='' WHERE id=?",(id,))
    def release_models(self):
        # Cleanup must not invalidate a finished output or stop the queue.
        self.idle_since=0
        if self.exit or not self.engine.lastmodel:return
        try:
            self.engine.free()
            self.release_error=''
        except Exception:
            logging.exception('自动卸载模型失败')
            self.release_error='自动卸载模型失败，可在引擎页手动释放显存。'
    def worker(self):
        while not self.exit:
            self.wake.wait(1)
            if self.exit:break
            with self.lock:
                job=self.db.execute("SELECT * FROM jobs WHERE state='queued' ORDER BY rank,id LIMIT 1").fetchone()
                external=self.speech.take(bool(job))
                if external:
                    self.idle_since=0
                    self.running=-1
                    self.ctrl=''
                elif not job:
                    self.wake.clear()
                    delay=self.opts.get('idleMinutes',5)
                    if not self.idle_since or not (self.opts.get('unloadAfterTask') or
                            delay and time.monotonic()-self.idle_since>=delay*60):continue
                    self.running=-1
                else:
                    self.idle_since=0
                    self.running=id=job['id']
                    self.ctrl=''
                    start=time.time()
                    self.db.execute("UPDATE jobs SET state='working',started=? WHERE id=?",(start,id))
            if external:
                self.speech.render(external)
                continue
            if not job:
                self.release_models()
                self.running=None
                continue
            doc=json.loads(job['doc'])
            state='done';error='';out=''
            try:
                if doc['mode']=='image':
                    out=self.images.render(doc,lambda:self.exit or bool(self.ctrl))
                    self.db.execute('UPDATE jobs SET done=1 WHERE id=?',(id,))
                else:out=self.process(id,doc)
            except InterruptedError:state='cancelled' if self.ctrl=='cancel' else ('interrupted' if self.exit else 'paused')
            except Exception as exc:
                logging.exception('任务 %s',id)
                state='interrupted' if self.exit else 'failed'
                error=str(exc)[:600]
                if 'out of memory' in error.lower():error='显存不足，请释放显存后重试。'+error
            if self.opts.get('unloadAfterTask'):self.release_models()
            elif self.engine.lastmodel:self.idle_since=time.monotonic()
            with self.lock:
                self.db.execute("UPDATE jobs SET state=?,doc=?,output=?,error=?,elapsed=elapsed+? WHERE id=?",(state,dump(doc),out,error,time.time()-start,id))
                self.running=None
    def process(self,id,doc,temporary=None,cancelled=None):
        rows=doc['rows']
        done=doc['completed']
        folder=temporary or self.paths['projects']/'clips'/str(id)
        folder.mkdir(parents=True,exist_ok=True)
        abort=lambda:self.exit or self.ctrl=='cancel' or bool(cancelled and cancelled())
        for i,r in enumerate(rows):
            if not needed(doc,i) or i in done:continue
            if self.ctrl or abort():raise InterruptedError()
            g=self.meter.get('gpu',{})
            if not self.engine.lastmodel and g and g['free']<1600 and (gpu() or g)['free']<1600:
                raise ValueError('可用显存不足 1.6 GB，请释放显存或关闭占用显存的程序后重试')
            ref=doc.get('reference') if doc['mode']=='srt' and doc.get('routing')=='single' else r.get('sample')
            result=self.engine.render(doc,r,ref,rows[i-1] if i else None,abort)
            if abort():raise InterruptedError()
            if doc['mode']=='asr':
                if not result:raise ValueError('没有识别到语音')
                r['text']=result
                with self.lock:
                    for s in self.lib['samples']:
                        if s['id']==ref['id'] and s['file']==ref['file'] and s['text']==ref['text']:s['text']=result
                    write(self.library,self.lib)
            else:
                p=folder/(uid()+'.wav')
                audio.wavefile(p,audio.adjust(result,r,doc))
                r['audio']=str(p)
                if result.is_relative_to(self.engine.out):result.unlink(missing_ok=True)
            done.append(i)
            if temporary is None:self.db.execute('UPDATE jobs SET done=?,doc=? WHERE id=?',(len(done),dump(doc),id))
        if self.ctrl or abort():raise InterruptedError()
        if doc['mode']=='asr':return ''
        doc['result']=audio.export(doc,temporary or self.paths['outputs'],['mix'],doc.get('format','wav'))[0]
        return doc['result']

    def diagnostics(self):
        e=self.engine
        g=gpu()
        def test(label,fn):
            try:out=fn()
            except Exception as ex:
                logging.exception(label)
                return [label,False,str(ex)[:220]]
            return [label,bool(out),str(out or '未就绪')]
        def cuda():
            return run([e.py,'-s','-B','-c','import torch;assert torch.cuda.is_available();print(torch.__version__,torch.version.cuda)'],cwd=e.base,timeout=75).decode().strip()
        def nodes():
            if e.status()=='已就绪':
                for n in ('BreezeTTS2LoadModel','Qwen3ASRLoader','AudioConcat','LocalTTSSplitter','SaveAudioAdvanced'):
                    if not e.api('/object_info/'+n):raise ValueError('缺少 '+n)
                return '合成、转录、音频节点正常'
            return all((e.base/'ComfyUI/custom_nodes'/n).is_dir() for n in NODES) and '节点目录齐全，启动后可验证接口'
        def port():
            import socket
            if e.status()=='已就绪':return e.url
            with socket.socket() as s:
                s.bind(('127.0.0.1',e.preferred))
                return '端口可用'
        inv=self.model_inventory()
        return [test('NVIDIA 显卡与驱动',lambda:g and g['name']+' · '+g['driver']),test('CUDA 与 PyTorch',cuda),
            test('ComfyUI 引擎',lambda:e.py.exists() and (e.base/'ComfyUI/main.py').exists() and e.status()),
            test('自定义节点',nodes),test('模型文件',lambda:inv['shared']['ok'] and (inv['int8']['ok'] or inv['bf16']['ok']) and '大小匹配，可在向导校验哈希'),
            test('FFmpeg',lambda:run([audio.FF,'-version']).decode().splitlines()[0][:50]),test('本机端口',port),
            test('模型目录空间',lambda:round(shutil.disk_usage(self.paths['models']).free/1e9,2).__str__()+' GB')]
    def call(self,cmd,a):
        db=self.db
        e=self.engine
        if cmd=='status':return self.status(**a)
        if cmd=='community':return self.community.call(a)
        if cmd=='image':return self.images.call(a)
        if cmd=='speechConfig':return self.speech.settings()
        if cmd=='speechControl':return self.speech.update(a['op'],a.get('data',{}))
        if cmd=='historyIds':
            where=history_filter(a.get('category','all'))
            return [r[0] for r in db.execute(f'SELECT id FROM jobs WHERE {where}')]
        if cmd=='clearHistory':return self.clear_history(a['ids'],a.get('category','all'))
        if cmd=='config':return self.configinfo()
        if cmd=='detect':
            found=[]
            for disk in psutil.disk_partitions():
                if 'fixed' not in disk.opts:continue
                for d in Path(disk.mountpoint).glob('yzy-breezetts2-*/Windows*/*/app/ComfyUI_windows/ComfyUI/models'):
                    inv=assets.inventory(d)
                    if inv['shared']['ok'] and (inv['int8']['ok'] or inv['bf16']['ok']):found.append(str(d))
            return found
        if cmd=='settings':
            opts=a['opts']
            for key in ('autoASR','bottomPlayer','metrics','motion','unloadAfterTask','imageReference','imageChain','retryLock'):
                if key in opts and type(opts[key])!=bool:raise ValueError('开关选项无效')
            for key,choices in {'idleMinutes':(0,5,15,30),'backupCount':(5,10,20,30,50),
                    'autosaveSeconds':(15,30,60,180,300),'imageEdge':(512,768,1024,1280,1536,2048)}.items():
                if key in opts and (type(opts[key])!=int or opts[key] not in choices):raise ValueError('设置值无效')
            if 'glass' in opts and (type(opts['glass'])!=int or not 0<=opts['glass']<=100):raise ValueError('玻璃透明度无效')
            for key in ('color','accent'):
                if key in opts and not re.fullmatch('#[0-9a-fA-F]{6}',str(opts[key])):raise ValueError('配色无效')
            for key,values in {'theme':('system','light','dark'),'boot':('auto','lazy','manual'),
                    'start':('home','last','clone','voices','community','design','multi','srt','image','queue','api','engine','settings'),
                    'closeMode':('ask','tray','exit'),'cloneMode':('advanced','basic')}.items():
                if key in opts and opts[key] not in values:raise ValueError('设置选项无效')
            if 'naming' in opts and (not isinstance(opts['naming'],str) or len(opts['naming'])>160):
                raise ValueError('成品命名模板最多 160 个字')
            defaults=opts.get('defaults')
            if defaults is not None and (not isinstance(defaults,dict) or defaults.get('model','int8') not in ('int8','bf16')):
                raise ValueError('默认语音模型无效')
            if defaults:
                if defaults.get('format','wav') not in ('wav','flac','mp3'):raise ValueError('默认格式无效')
                for key,lo,hi in [('speed',.5,2),('gap',0,10)]:
                    if key in defaults and (type(defaults[key]) not in (float,int) or not lo<=defaults[key]<=hi):
                        raise ValueError('默认语速或间隔无效')
            if 'updates' in opts and opts['updates'] not in ('check','manual','download'):raise ValueError('更新方式无效')
            if 'githubAuth' in opts and type(opts['githubAuth'])!=bool:raise ValueError('授权选项无效')
            if 'port' in opts and (type(opts['port'])!=int or not 0<=opts['port']<65536):
                raise ValueError('端口必须为 0 至 65535 的整数')
            if 'models' in opts:
                p=assets.choose(opts['models'])
                opts['models']=str(p)
                if p!=self.paths['models']:
                    if self.running or self.transfer.info['busy']:raise ValueError('请等待当前操作完成')
                    if not p.exists():p.mkdir(parents=True)
                    e.stop()
                    e.models=self.paths['models']=p
                    if self.transfer.info.get('job'):self.transfer=assets.Transfer()
            write(self.config,{**self.opts,**opts})
            self.opts.update(opts)
            if 'unloadAfterTask' in opts or 'idleMinutes' in opts:self.wake.set()
            if ('boot' in opts or 'models' in opts) and not self.transfer.info['busy'] and self.opts.get('boot','auto')=='auto' and self.engine.py.exists() and e.status()=='未启动':background(self.boot)
            return self.configinfo()
        if cmd=='parse':
            return audio.parse(a['doc'],role_names(self.lib))
        if cmd=='readText':return textfile(Path(a['path']))
        if cmd=='submit':return self.submit(**a)
        if cmd=='job':return json.loads(self.getjob(a['id'])['doc'])
        if cmd=='action':return self.action(**a)
        if cmd=='save':return self.save(**a)
        if cmd=='open':
            path=Path(a['path'])
            doc=open_project(path,self.paths['projects'])
            db.execute('INSERT OR REPLACE INTO projects VALUES (?,?)',(str(path),time.time()))
            return doc
        if cmd=='export':return audio.export(a['doc'],Path(a.get('folder') or self.paths['outputs']),a['kinds'],a['format'])
        if cmd=='inspect':return audio.inspect(a['file'])
        if cmd=='trim':return audio.trim(folder=self.paths['outputs'],**a)
        if cmd=='scan':return self.scan(**a)
        if cmd=='add':
            with self.lock:return self.add(**a)
        if cmd=='editSample':return self.edit_sample(**a)
        if cmd=='removeRole':
            with self.lock:
                rid=a['id']
                roles=[r for r in self.lib['roles'] if r['id']!=rid]
                if len(roles)==len(self.lib['roles']):raise ValueError('角色已移除，请刷新音色库')
                if {s['id'] for s in self.lib['samples'] if s['role']==rid}!=set(a['samples']):
                    raise ValueError('角色样本已变更，请刷新音色库后重新确认')
                # Saved projects and queued jobs still reference these recordings.
                lib=dict(self.lib,roles=roles,samples=[s for s in self.lib['samples'] if s['role']!=rid])
                write(self.library,lib)
                self.lib=lib
                return lib
        if cmd=='transcribe':return self.transcribe(a['id'])
        if cmd=='library':
            with self.lock:
                if {r['id'] for r in a['lib']['roles']}!={r['id'] for r in self.lib['roles']}:
                    raise ValueError('角色列表已变更，请刷新音色库后重试')
                lib=dict(a['lib'],samples=self.lib['samples'])
                write(self.library,lib)
                self.lib=lib
                return lib
        if cmd=='favoriteVoice':
            with self.lock:
                lib=copy.deepcopy(self.lib)
                role=next((r for r in lib['roles'] if r['id']==a['id']),None)
                if not role:raise ValueError('角色已移除，请刷新音色库')
                role['fav']=bool(a['favorite'])
                write(self.library,lib)
                self.lib=lib
                return role['fav']
        if cmd in ('preset','castPreset'):
            dest=self.casts if cmd=='castPreset' else self.presets
            presets=read(dest,{})
            if a.get('params'):presets[a['name']]=a['params']
            else:presets.pop(a['name'],None)
            write(dest,presets)
            return presets
        if cmd=='models':
            groups,repair=a.get('groups'),a.get('repair')
            if not isinstance(groups,list) or not groups or any(k not in ('int8','bf16','shared','asr') for k in groups):
                raise ValueError('请选择有效的模型')
            if type(repair)!=bool:raise ValueError('请选择下载或校验')
            if repair and self.running:raise ValueError('请等待当前生成结束')
            self.transfer.launch(self.transfer.models,self.paths['models'],groups,repair,job=dict(groups=groups,repair=repair))
            return
        if cmd=='pauseDownload':self.transfer.stop.set();return
        if cmd=='runtime':
            if self.running or self.speech.server or self.transfer.info['busy'] or db.execute("SELECT 1 FROM jobs WHERE state='queued'").fetchone():
                raise ValueError('请先完成队列和下载，并停止 API 服务')
            e.stop()
            self.transfer.launch(self.transfer.runtime,a['path'],self.paths['cache'],self.opts.get('githubAuth',False))
            return
        if cmd=='releases':
            if a.get('check'):self.release_check()
            return self.update_status()
        if cmd=='pauseUpdate':self.updater.stop.set();return
        if cmd=='update':
            if not self.release.get('asset') or not self.release.get('new'):raise ValueError('请先检查新版本')
            self.updater.launch(self.fetch_update,False)
            return self.update_status()
        if cmd=='revealUpdate':return self.checked_installer()['path']
        if cmd=='installUpdate':
            if self.running or self.transfer.info['busy'] or self.speech.server or db.execute("SELECT 1 FROM jobs WHERE state='queued'").fetchone():
                raise ValueError('请先完成或暂停队列、下载，并停止 API 服务')
            return self.checked_installer()
        if cmd=='diagnose':return self.diagnostics()
        if cmd=='engine':
            if a['op']=='start':
                if self.transfer.info['busy']:raise ValueError('请等待文件操作完成')
                background(self.boot)
            elif self.running:raise ValueError('请先暂停正在执行的任务')
            elif a['op']=='stop':e.stop()
            elif a['op']=='free':
                e.free()
                self.release_error=''
            return
        if cmd=='restore':
            name=Path(a['name']).name
            src=APP/'templates'/name
            if src.suffix!='.json' or not src.is_file():raise ValueError('找不到模板')
            p=self.templates/name
            if p.exists():shutil.copy2(p,audio.unique(self.paths['backups']/name))
            shutil.copyfile(src,p)
            return
        if cmd=='logs':
            texts=[]
            for p in (self.log,e.log):
                if p.is_file():
                    with p.open('rb') as f:
                        f.seek(max(0,p.stat().st_size-10000))
                        texts.append(f.read().decode('utf8','replace'))
            return '\n'.join(texts)
        if cmd=='shutdown':self.close();return
        raise ValueError('没有此操作')

if __name__=='__main__':
    sys.stdin.reconfigure(encoding='utf8')
    sys.stdout.reconfigure(encoding='utf8')
    studio=Studio(sys.argv[1],check_updates='--updates' in sys.argv[2:])
    from concurrent.futures import ThreadPoolExecutor
    output=threading.Lock()
    def respond(msg):
        try:
            data=studio.call(msg['cmd'],msg.get('args',{}))
            reply=dict(installer=data,id=msg['id']) if msg['cmd']=='installUpdate' else dict(id=msg['id'],data=data)
        except Exception as ex:
            logging.exception('命令 %s',msg['cmd'])
            reply=dict(id=msg['id'],error=str(ex) or type(ex).__name__)
        with output:print(dump(reply),flush=True)
    # Serialize account changes and cloud transfers without stalling local editing and playback.
    network=ThreadPoolExecutor(max_workers=1)
    portraits=ThreadPoolExecutor(max_workers=3)
    edits=ThreadPoolExecutor(max_workers=1)
    vision=ThreadPoolExecutor(max_workers=1)
    try:
        for line in sys.stdin:
            msg=json.loads(line)
            args=msg.get('args') or {}
            local=isinstance(args,dict) and (args.get('op')=='status' or
                (args.get('scope')=='local' and args.get('op') in ('list','play','download')))
            if msg['cmd']=='image':
                (vision if args.get('op') in ('optimize','test','preview','check') else edits).submit(respond,msg)
            elif msg['cmd']=='action' and args.get('op')=='removeOutput':edits.submit(respond,msg)
            elif msg['cmd']=='community' and args.get('op')=='portrait':portraits.submit(respond,msg)
            elif msg['cmd']=='community' and not local:network.submit(respond,msg)
            else:respond(msg)
            if studio.exit:break
    finally:
        network.shutdown(wait=False,cancel_futures=True)
        portraits.shutdown(wait=False,cancel_futures=True)
        edits.shutdown(wait=False,cancel_futures=True)
        vision.shutdown(wait=False,cancel_futures=True)
        studio.close()
