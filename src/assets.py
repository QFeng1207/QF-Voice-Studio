"""Version-pinned artifacts. Hash a completed partial before replacing any file."""
import hashlib,json,os,shutil,urllib.request,urllib.error,zipfile,uuid,threading,time,re,subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from http.client import IncompleteRead, RemoteDisconnected
from engine import APP
MANIFEST=json.loads((APP/'models.json').read_bytes())
RUNTIME=json.loads((APP/'runtime.json').read_bytes())
BUILD=json.loads((APP/'version.json').read_bytes())
VERSION=BUILD['version']
REPO=BUILD['repo']
RELEASES='https://api.github.com/repos/'+REPO+'/releases/'
AGENT='QF-STUDIO/'+VERSION
def sha(file):
    with file.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def sized(file,meta):return file.is_file() and file.stat().st_size==meta['bytes']
def valid(file,meta):return sized(file,meta) and sha(file)==meta['sha']
def choose(folder):
    p=Path(folder).resolve()
    for root in (p,p/'app/ComfyUI_windows/ComfyUI/models',p/'ComfyUI_windows/ComfyUI/models',p/'ComfyUI/models',p/'models',p.parent,p.parent.parent):
        if (root/'breezetts2/drbaph_Breeze-TTS-2-comfyui').is_dir():return root
    return p
def inventory(root,damaged=()):
    res={}
    for group in ('int8','bf16','shared','asr'):
        missing=[];size=need=0
        for n,m in MANIFEST.items():
            if m['group']!=group:continue
            size+=m['bytes']
            target=root/n
            if not sized(target,m) or target in damaged:
                missing.append(n)
                if not sized(APP/'defaults'/n,m):
                    part=target.with_name(target.name+'.qf.part')
                    try:offset=part.stat().st_size
                    except FileNotFoundError:offset=0
                    need+=m['bytes']-(offset if offset<=m['bytes'] else 0)
        res[group]=dict(size=size,need=need,missing=missing,ok=not missing,damaged=any(root/n in damaged for n in missing))
    return res
def getfile(dest,meta,progress,stop,token=None):
    for attempt in range(3):
        try:return download_once(dest,meta,progress,stop,token)
        except (urllib.error.URLError,TimeoutError,ConnectionError,IncompleteRead,RemoteDisconnected) as ex:
            if attempt==2 or isinstance(ex,urllib.error.HTTPError) and ex.code not in (408,429,500,502,503,504):raise
            progress(f'连接中断，正在重试 {attempt+1}/2',0)
            if stop.wait(2**attempt):raise InterruptedError()
def download_once(dest,meta,progress,stop,token):
    dest.parent.mkdir(exist_ok=True,parents=True)
    tmp=dest.with_name(dest.name+'.qf.part')
    size=meta['bytes']
    if not meta['url'].startswith('https://'):raise ValueError('需要 HTTPS 地址')
    offset=tmp.stat().st_size if tmp.exists() else 0
    if offset==size and valid(tmp,meta):
        if stop.is_set():raise InterruptedError()
        if dest.exists():dest.rename(dest.with_name(dest.name+'.backup-'+uuid.uuid4().hex[:8]))
        tmp.replace(dest)
        return
    if offset>=size:offset=0
    if shutil.disk_usage(dest.parent).free<size-offset+10000000:raise OSError('存储空间不足')
    if stop.is_set():raise InterruptedError()
    url=RELEASES+'assets/'+str(int(meta['id'])) if token else meta['url']
    req=urllib.request.Request(url,headers={'User-Agent':AGENT})
    if offset:req.add_header('Range',f'bytes={offset}-')
    if token:
        req.add_header('Accept','application/octet-stream')
        req.add_unredirected_header('Authorization','Bearer '+token)
    with urllib.request.urlopen(req,timeout=50) as response:
        if not response.geturl().startswith('https://'):raise ValueError('下载源重定向异常')
        if response.status==200:offset=0
        elif response.status!=206 or response.headers.get('Content-Range')!=f'bytes {offset}-{size-1}/{size}':raise ValueError('服务器断点响应异常')
        with tmp.open('ab' if offset else 'wb') as f:
            while b:=response.read(1024*1024):
                if stop.is_set():raise InterruptedError()
                if f.tell()+len(b)>size:raise ValueError('文件超过预期大小')
                f.write(b)
                progress(dest.name,f.tell()/size)
    if stop.is_set():raise InterruptedError()
    if tmp.stat().st_size<size:raise ConnectionError('连接提前结束，请重试')
    if not valid(tmp,meta):
        if tmp.stat().st_size>=size:tmp.unlink()
        raise ValueError('文件不完整或 SHA-256 不符，请重试。原文件已保留')
    if dest.exists():dest.rename(dest.with_name(dest.name+'.backup-'+uuid.uuid4().hex[:8]))
    tmp.replace(dest)
def github_token(enabled):
    if not enabled:return None
    # Explicit opt-in. Use only the installed Windows helper, never a repo-defined command.
    helper=Path(os.environ['ProgramFiles'])/'Git/mingw64/bin/git-credential-manager.exe'
    try:
        proc=subprocess.run([helper,'get'],input=b'protocol=https\nhost=github.com\n\n',
            stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=15,creationflags=subprocess.CREATE_NO_WINDOW,
            env={**os.environ,'GCM_INTERACTIVE':'never','GIT_TERMINAL_PROMPT':'0'})
        key=next((s[9:] for s in proc.stdout.splitlines() if s.startswith(b'password=')),b'')
        if proc.returncode==0 and key:return key.decode('ascii')
    except (OSError,subprocess.TimeoutExpired,UnicodeError):pass
    raise ValueError('未找到本机 GitHub 授权，请先用 Git for Windows 登录有仓库权限的账号，或关闭私有访问。')

def latest(token=None,current=False):
    runtime_version=RUNTIME.get('release',VERSION)
    endpoint='tags/v'+runtime_version if current else 'latest'
    req=urllib.request.Request(RELEASES+endpoint,headers={'User-Agent':AGENT,'Accept':'application/vnd.github+json'})
    if token:req.add_unredirected_header('Authorization','Bearer '+token)
    try:
        with urllib.request.urlopen(req,timeout=14) as response:
            release=json.loads(response.read(2000000))
    except urllib.error.HTTPError as ex:
        if ex.code==404:raise ValueError('未找到可访问的版本。私有仓库请在「版本与更新」开启本机 GitHub 授权。') from ex
        if ex.code in (401,403,429):raise ValueError('GitHub 拒绝访问或请求过于频繁，请检查账号权限并稍后重试。') from ex
        raise
    tag=release['tag_name']
    if release.get('draft') or release.get('prerelease') or not re.fullmatch(r'v[0-9]+\.[0-9]+\.[0-9]+',tag):
        raise ValueError('未找到正式发布的有效版本')
    version=tag[1:]
    if current and version!=runtime_version:raise ValueError('运行环境版本不匹配')
    newer=tuple(map(int,version.split('.')))>tuple(map(int,VERSION.split('.')))
    result={'version':version,'new':newer or (version==VERSION and bool(BUILD.get('prerelease'))),'notes':str(release.get('body') or '')[:1200]}
    parts=[]
    for a in release.get('assets',[]):
        n=a['name']
        url=a['browser_download_url']
        if url!=f'https://github.com/{REPO}/releases/download/{tag}/{n}' or a.get('state')!='uploaded':continue
        if not re.fullmatch('sha256:[0-9a-f]{64}',a.get('digest') or ''):continue
        if type(a.get('size'))!=int or not 0<a['size']<2**31 or type(a.get('id'))!=int:continue
        asset=dict(url=url,bytes=a['size'],sha=a['digest'][7:],name=n,id=a['id'])
        if n==f'QF-Voice-Studio-{version}-Lite-x64.exe':result['asset']=asset
        if current and re.fullmatch(re.escape(RUNTIME['name'])+r'\.[0-9]{3}',n):parts.append(asset)
    if current:
        parts.sort(key=lambda a:a['name'])
        if sum(a['bytes'] for a in parts)!=RUNTIME['bytes'] or any(a['name']!=RUNTIME['name']+f'.{i:03}' for i,a in enumerate(parts,1)):
            raise ValueError('此版本的运行库分卷不完整，请稍后重试或导入本地包。')
        result['parts']=parts
    return result

class Transfer:
    def __init__(self):
        self.stop=threading.Event()
        self.damaged=set()
        self.info=dict(busy=False,msg='',percent=0,state='idle')
    def launch(self,fn,*args,job=None):
        if self.info['busy']:raise ValueError('已有文件操作正在进行')
        self.stop.clear()
        self.info=dict(busy=True,msg='正在准备',percent=0,state='working',job=job)
        def work():
            try:msg=fn(*args) or '操作完成';state='done'
            except InterruptedError:msg='已暂停。下次下载会从断点继续';state='paused'
            except Exception as e:msg='未完成 · '+str(e)[:400];state='failed'
            self.info=dict(busy=False,msg=msg,percent=100 if state=='done' else self.info['percent'],state=state,job=job)
        threading.Thread(target=work,daemon=True).start()
    def progress(self,label,pct):
        self.info=dict(self.info,busy=True,msg=label,percent=round(100*pct,1),state='working')
    def models(self,root,groups,repair):
        groups=set(groups)
        if groups & {'int8','bf16'}:groups.add('shared')
        files=[(n,m) for n,m in MANIFEST.items() if m['group'] in groups]
        if not files:raise ValueError('尚未选择模型')
        broken=[]
        total=sum(m['bytes'] for _,m in files)
        completed=0
        for n,m in files:
            if self.stop.is_set():raise InterruptedError()
            target=root/n
            before=completed
            completed+=m['bytes']
            self.progress('校验 '+target.name,before/total)
            if valid(target,m):
                self.damaged.discard(target)
                continue
            if target.is_file():self.damaged.add(target)
            if not repair:
                broken.append(target.name)
                continue
            if self.stop.is_set():raise InterruptedError()
            source=APP/'defaults'/n
            if valid(source,m):
                target.parent.mkdir(parents=True,exist_ok=True)
                tmp=target.with_name(target.name+'.qf.part')
                shutil.copyfile(source,tmp)
                if target.exists():target.rename(target.with_name(target.name+'.backup-'+uuid.uuid4().hex[:8]))
                tmp.replace(target)
            else:
                def progress(name,pct):
                    self.progress(name,(before+m['bytes']*pct)/total)
                getfile(target,m,progress,self.stop)
            self.damaged.discard(target)
        return '缺失或损坏 · '+', '.join(broken) if broken else f'已通过 SHA-256 校验，共 {len(files)} 个文件'
    def update(self,asset,cache,token=None):
        target=cache/asset['name']
        if not valid(target,asset):getfile(target,asset,self.progress,self.stop,token)
        return '更新包已验证，等待安装'
    def github_runtime(self,cache,private):
        archive=cache/RUNTIME['name']
        if valid(archive,RUNTIME):return archive
        self.progress('正在获取配套运行库',0)
        token=github_token(private)
        parts=latest(token,current=True)['parts']
        joined=cache/(RUNTIME['name']+'.'+RUNTIME['sha'][:12]+'.joining')
        offset=0
        with joined.open('r+b' if joined.exists() else 'w+b') as out:
            for i,part in enumerate(parts,1):
                if self.stop.is_set():raise InterruptedError()
                size=part['bytes']
                # Only resume from a verified part boundary, even after a hard exit.
                if joined.stat().st_size>=offset+size:
                    h=hashlib.sha256()
                    for start in range(0,size,2**20):h.update(out.read(min(2**20,size-start)))
                    if h.hexdigest()==part['sha']:
                        offset+=size
                        continue
                out.seek(offset)
                out.truncate()
                local=cache/(part['name']+'.'+RUNTIME['sha'][:12])
                if shutil.disk_usage(cache).free<RUNTIME['bytes']-offset+size:raise OSError('运行库下载空间不足')
                def progress(name,pct):
                    self.progress(f'下载运行库 · 第 {i}/{len(parts)} 卷',(offset+size*pct)/RUNTIME['bytes'])
                if not valid(local,part):getfile(local,part,progress,self.stop,token)
                with local.open('rb') as f:shutil.copyfileobj(f,out,2**20)
                out.flush()
                local.unlink()
                offset+=size
            out.truncate(offset)
        self.progress('正在校验完整运行库',1)
        if not valid(joined,RUNTIME):raise ValueError('完整运行库校验失败，原有环境已保留')
        if archive.exists():archive.rename(archive.with_name(archive.name+'.backup-'+uuid.uuid4().hex[:8]))
        joined.replace(archive)
        return archive
    def runtime(self,path,cache,private=False):
        if path=='github':
            archive=self.github_runtime(cache,private)
        elif path.startswith('https://'):
            archive=cache/RUNTIME['name']
            if not valid(archive,RUNTIME):getfile(archive,dict(RUNTIME,url=path),self.progress,self.stop)
        else:archive=Path(path)
        self.progress('校验运行环境',0)
        if not valid(archive,RUNTIME):raise ValueError('请提供本版本的 '+RUNTIME['name']+'，大小或 SHA-256 不匹配')
        target=APP/'engine'
        if self.stop.is_set():raise InterruptedError()
        with TemporaryDirectory(dir=APP,prefix='engine.pending-') as scratch:
            self.install_runtime(archive,Path(scratch)/'engine',target)
        return '运行环境已安装，可启动引擎'
    def install_runtime(self,archive,temp,target):
        with zipfile.ZipFile(archive) as z:
            items=z.infolist()
            if shutil.disk_usage(APP).free<sum(i.file_size for i in items):raise ValueError('运行环境解压空间不足')
            for i,item in enumerate(items):
                if self.stop.is_set():raise InterruptedError()
                if not (temp/item.filename).resolve().is_relative_to(temp):raise ValueError('无效目录')
                z.extract(item,temp)
                if i%40==0:self.progress('安装运行环境',i/len(items))
            (temp/'qf-runtime-files.txt').write_text('\n'.join(i.filename for i in items),encoding='utf8')
        if not (temp/'python_embeded/python.exe').is_file() or not (temp/'ComfyUI/main.py').is_file():
            raise ValueError('运行环境缺少必要组件')
        backup=APP/('engine.backup-'+uuid.uuid4().hex[:8])
        if target.exists():target.rename(backup)
        try:temp.rename(target)
        except Exception:
            if backup.exists():backup.rename(target)
            raise
