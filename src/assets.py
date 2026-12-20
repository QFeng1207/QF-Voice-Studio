"""Version-pinned artifacts. Hash a completed partial before replacing any file."""
import hashlib,json,os,shutil,urllib.request,urllib.error,zipfile,uuid,threading,time,re
from pathlib import Path
from engine import APP
MANIFEST=json.loads((APP/'models.json').read_bytes())
RUNTIME=json.loads((APP/'runtime.json').read_bytes())
def sha(file):
    with file.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def sized(file,meta):return file.is_file() and file.stat().st_size==meta['bytes']
def valid(file,meta):return sized(file,meta) and sha(file)==meta['sha']
def choose(folder):
    p=Path(folder).resolve()
    for root in (p,p/'app/ComfyUI_windows/ComfyUI/models',p/'ComfyUI_windows/ComfyUI/models',p/'ComfyUI/models',p/'models',p.parent,p.parent.parent):
        if (root/'breezetts2/drbaph_Breeze-TTS-2-comfyui').is_dir():return root
    return p
def inventory(root):
    res={}
    for group in ('int8','bf16','shared','asr'):
        missing=[];size=need=0
        for n,m in MANIFEST.items():
            if m['group']!=group:continue
            size+=m['bytes']
            if not sized(root/n,m):
                missing.append(n)
                if not (APP/'defaults'/n).is_file():need+=m['bytes']
        res[group]=dict(size=size,need=need,missing=missing,ok=not missing)
    return res
def getfile(dest,meta,progress,stop):
    dest.parent.mkdir(exist_ok=True,parents=True)
    tmp=dest.with_name(dest.name+'.qf.part')
    size=meta['bytes']
    if not meta['url'].startswith('https://'):raise ValueError('需要 HTTPS 地址')
    offset=tmp.stat().st_size if tmp.exists() else 0
    if offset>=size:offset=0
    if shutil.disk_usage(dest.parent).free<size-offset+10000000:raise OSError('存储空间不足')
    req=urllib.request.Request(meta['url'],headers={'User-Agent':'QF-Voice-Studio/0.1','Range':f'bytes={offset}-'} if offset else {'User-Agent':'QF-Voice-Studio/0.1'})
    with urllib.request.urlopen(req,timeout=50) as response:
        if not response.geturl().startswith('https://'):raise ValueError('下载源重定向异常')
        if response.status==200:offset=0
        elif response.status!=206 or not response.headers.get('Content-Range','').startswith(f'bytes {offset}-'):raise ValueError('服务器断点响应异常')
        with tmp.open('ab' if offset else 'wb') as f:
            while b:=response.read(1024*1024):
                if stop.is_set():raise InterruptedError()
                if f.tell()+len(b)>size:raise ValueError('文件超过预期大小')
                f.write(b)
                progress(dest.name,f.tell()/size)
    if not valid(tmp,meta):
        if tmp.stat().st_size>=size:tmp.unlink()
        raise ValueError('文件不完整或 SHA-256 不符，请重试。原文件已保留')
    if dest.exists():dest.rename(dest.with_name(dest.name+'.backup-'+uuid.uuid4().hex[:8]))
    tmp.replace(dest)
def latest(repo):
    if not re.fullmatch(r'QFeng1207/[A-Za-z0-9._-]{1,96}',repo):
        raise ValueError('请先设置作者的 GitHub 发布仓库')
    req=urllib.request.Request('https://api.github.com/repos/'+repo+'/releases/latest',headers={'User-Agent':'QF-Voice-Studio/0.1'})
    try:
        with urllib.request.urlopen(req,timeout=14) as response:
            release=json.loads(response.read(2000000))
    except urllib.error.HTTPError as ex:
        if ex.code==404:raise ValueError('此仓库没有可用的公开版本') from ex
        raise
    version=release['tag_name'].removeprefix('v')
    if not re.fullmatch(r'\d+\.\d+\.\d+',version):raise ValueError('版本格式不匹配')
    result={'version':version,'new':tuple(map(int,version.split('.')))>(0,1,0),'notes':str(release.get('body') or '')[:1200]}
    for a in release.get('assets',[]):
        n=a['name']
        url=a['browser_download_url']
        if not url.startswith('https://github.com/'+repo+'/releases/download/'):continue
        if n==RUNTIME['name'] and a['size']==RUNTIME['bytes']:result['runtime']=url
        if n=='QF-Voice-Studio-'+version+'-Lite-x64.exe' and re.fullmatch('sha256:[0-9a-f]{64}',a.get('digest') or ''):
            result['asset']=dict(url=url,bytes=a['size'],sha=a['digest'][7:],name=n)
    return result

class Transfer:
    def __init__(self):
        self.stop=threading.Event()
        self.info=dict(busy=False,msg='',percent=0)
    def launch(self,fn,*args):
        if self.info['busy']:raise ValueError('已有文件操作正在进行')
        self.stop.clear()
        self.info=dict(busy=True,msg='正在准备',percent=0)
        def work():
            try:msg=fn(*args) or '操作完成'
            except InterruptedError:msg='已暂停。下次下载会从断点继续'
            except Exception as e:msg='未完成 · '+str(e)[:400]
            self.info=dict(busy=False,msg=msg,percent=0)
        threading.Thread(target=work,daemon=True).start()
    def progress(self,label,pct):
        self.info=dict(busy=True,msg=label,percent=round(100*pct,1))
    def models(self,root,groups,repair):
        groups=set(groups)
        if groups & {'int8','bf16'}:groups.add('shared')
        files=[(n,m) for n,m in MANIFEST.items() if m['group'] in groups]
        if not files:raise ValueError('尚未选择模型')
        broken=[]
        for i,(n,m) in enumerate(files):
            if self.stop.is_set():raise InterruptedError()
            target=root/n
            self.progress('校验 '+target.name,i/len(files))
            if valid(target,m):continue
            if not repair:
                broken.append(target.name)
                continue
            source=APP/'defaults'/n
            if valid(source,m):
                target.parent.mkdir(parents=True,exist_ok=True)
                tmp=target.with_name(target.name+'.qf.part')
                shutil.copyfile(source,tmp)
                if target.exists():target.rename(target.with_name(target.name+'.backup-'+uuid.uuid4().hex[:8]))
                tmp.replace(target)
            else:getfile(target,m,self.progress,self.stop)
        return '缺失或损坏 · '+', '.join(broken) if broken else f'已通过 SHA-256 校验，共 {len(files)} 个文件'
    def update(self,asset,cache):
        target=cache/asset['name']
        if not valid(target,asset):getfile(target,asset,self.progress,self.stop)
        return '更新包已验证，等待安装'
    def runtime(self,path,cache):
        if path.startswith('https://'):
            archive=cache/RUNTIME['name']
            if not valid(archive,RUNTIME):getfile(archive,dict(RUNTIME,url=path),self.progress,self.stop)
        else:archive=Path(path)
        self.progress('校验运行环境',0)
        if not valid(archive,RUNTIME):raise ValueError('请提供本版本的 '+RUNTIME['name']+'，大小或 SHA-256 不匹配')
        target=APP/'engine'
        temp=APP/'engine.pending'
        temp.mkdir(exist_ok=True)
        with zipfile.ZipFile(archive) as z:
            items=z.infolist()
            if shutil.disk_usage(APP).free<sum(i.file_size for i in items):raise ValueError('运行环境解压空间不足')
            for i,item in enumerate(items):
                if self.stop.is_set():raise InterruptedError()
                if not (temp/item.filename).resolve().is_relative_to(temp):raise ValueError('无效目录')
                z.extract(item,temp)
                if i%40==0:self.progress('安装运行环境',i/len(items))
            (temp/'qf-runtime-files.txt').write_text('\n'.join(i.filename for i in items),encoding='utf8')
        backup=APP/('engine.backup-'+uuid.uuid4().hex[:8])
        if target.exists():target.rename(backup)
        try:temp.rename(target)
        except Exception:
            if backup.exists():backup.rename(target)
            raise
        return '运行环境已安装，可启动引擎'
