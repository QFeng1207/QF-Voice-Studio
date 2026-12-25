"""Local image projects, immutable input snapshots and versioned edits."""
import base64, hashlib, io, re, secrets, threading, time, uuid
from pathlib import Path
from PIL import Image, ImageOps, UnidentifiedImageError
from image_workflow import Comfy, DEFAULT_NEGATIVE, image_inventory, model_root, missing_models, png
from vision import Vision, uri

DEFAULTS=dict(base='original',ref='',mask='',memory=[],hide=False,strict=False,edge=768,expand=50,
    blend=32,fill=True,context=1.2,hipass=.1,steps=25,cfg=1,denoise=1,seed='',negative=DEFAULT_NEGATIVE,
    prompt='',raw='',candidate='',locked=False,revision='',model='',selected='',lastSeed='',lastJob=0,
    chain=False,retryLock=True,pendingBase=0)
LIMITS=dict(edge=(256,2048),expand=(0,512),blend=(0,256),context=(1,10),hipass=(0,1),steps=(1,100),cfg=(0,20),denoise=(.01,1))
def key():return uuid.uuid4().hex
def ident(s):
    if not isinstance(s,str) or not re.fullmatch('[a-f0-9]{32}',s):raise ValueError('图片编号无效')
    return s

def image_file(folder,name):
    return folder/((name if name=='original' else ident(name))+'.png')

def load_image(source):
    try:
        with Image.open(source,formats=['PNG','JPEG','WEBP','BMP']) as im:
            if im.width*im.height>40000000 or max(im.size)>16384:raise ValueError('图片过大，请使用 4000 万像素以内的图片')
            alpha='A' in im.getbands() or 'transparency' in im.info
            out=ImageOps.exif_transpose(im).convert('RGBA' if alpha else 'RGB')
            out.info.clear()
            return out
    except (UnidentifiedImageError,OSError,Image.DecompressionBombError):
        raise ValueError('请使用有效的 PNG、JPG、WebP 或 BMP 图片') from None

def data_image(data):
    if len(data)>56*1024*1024:raise ValueError('请使用文件选择器导入大图')
    return load_image(io.BytesIO(base64.b64decode(data.split(',',1)[-1],validate=True)))

def mask_uri(mask):
    im=Image.new('RGBA',mask.size,(255,255,255,0))
    im.putalpha(mask)
    return uri(im)

def check_settings(s):
    for k,(low,high) in LIMITS.items():
        v=s[k]
        if type(v) not in (int,float) or not low<=v<=high:raise ValueError(f'请检查参数 {k}，允许 {low} 至 {high}')
        if k in ('edge','steps','expand','blend') and type(v)!=int:raise ValueError('边长、步数和像素数需要为整数')
    if s['edge']%32:raise ValueError('处理边长应为 32 的倍数')
    if not s['prompt'].strip():raise ValueError('请先描述要修改的内容')
    if s['seed']!='' and (not str(s['seed']).isdigit() or not 0<=int(s['seed'])<2**53):
        raise ValueError('种子范围为 0 至 9007199254740991，留空随机')

class ImageEditor:
    def __init__(self,studio,read,write):
        self.studio,self.read,self.write=studio,read,write
        self.root=studio.paths['projects']/'image-edits'
        self.library=studio.paths['presets']/'image-prompts.json'
        self.vision=Vision(studio.config.parent/'image-settings.json',read,write)
        self.comfy=Comfy(studio.engine)
        self.model_path=studio.config.parent/'image-models.path'
        for p in (self.model_path,Path(__file__).with_name('local-image-models.path')):
            if p.is_file():
                studio.engine.image_models=Path(p.read_text(encoding='utf-8-sig').strip())
                break
        else:
            if not missing_models(studio.engine.models):studio.engine.image_models=studio.engine.models
    def settings(self):
        return dict(self.vision.settings(),imageModels=str(self.studio.engine.image_models or ''))
    def configure(self,a,models_only=False):
        engine=self.studio.engine
        path=a.get('imageModels','').strip()
        if path and path!=str(engine.image_models):
            root=model_root(path)
            with self.studio.lock:
                if self.studio.running or self.studio.transfer.info['busy'] or engine.status()=='启动中':
                    raise ValueError('请等当前任务或引擎启动结束后更换图像模型目录')
                if not models_only:self.vision.configure(a)
                restart=engine.status()=='已就绪'
                engine.stop()
                self.model_path.write_text(str(root),encoding='utf8')
                engine.image_models=root
                if restart:threading.Thread(target=self.studio.boot,daemon=True).start()
        elif not models_only:self.vision.configure(a)
        if models_only:return
        return self.settings()
    def project(self,pid):
        folder=self.root/ident(pid)
        if not (folder/'project.json').is_file():raise ValueError('找不到该图像工程')
        return folder
    def versions(self,folder):
        result=[]
        for p in (folder/'versions').glob('*.json'):
            v=self.read(p)
            path=image_file(folder,v['id'])
            if not path.is_file():continue
            v['file']=str(path)
            result.append(v)
        available={'original',*(v['id'] for v in result)}
        for v in result:
            if v['parent'] not in available:v['parent']=None
        return sorted(result,key=lambda i:i['time'])
    def remove_output(self,project,version,job):
        folder=self.project(project)
        version=ident(version)
        dest=image_file(folder,version)
        meta=folder/'versions'/(version+'.json')
        draft=folder/'draft.json'
        if (job and Path(job['output'])!=dest) or any(p.resolve()!=p for p in (dest,meta,draft)):
            raise ValueError('成品路径与图像工程不符，已取消删除')
        if self.read(meta,{}).get('id')!=version:
            raise ValueError('无法核对图片版本，已取消删除')
        s=self.read(draft,{})
        reset={k:DEFAULTS[k] for k in ('base','selected') if s.get(k)==version}
        if job and s.get('lastJob')==job['id']:reset['lastJob']=0
        dest.unlink(missing_ok=True)
        if reset:self.write(draft,{**s,**reset})
        meta.unlink()
        return reset
    def opened(self,folder):
        project=self.read(folder/'project.json')
        project.update(versions=self.versions(folder),draft={**DEFAULTS,**self.read(folder/'draft.json',{})},
                       original=str(folder/'original.png'))
        self.write(self.root/'recent.json',folder.name)
        return project
    def save_asset(self,folder,im):
        b=png(im)
        name=hashlib.sha256(b).hexdigest()[:32]
        p=image_file(folder,name)
        if not p.exists():p.write_bytes(b)
        return name
    def inputs(self,folder,s):
        if not s['mask']:raise ValueError('请先在底图上涂抹需要修改的区域')
        base=image_file(folder,s['base'])
        if not base.is_file():raise ValueError('该版本的底图已删除，请重新选择底图')
        src=load_image(base)
        with Image.open(image_file(folder,s['mask'])) as m:mask=m.convert('L')
        if mask.size!=src.size or not mask.getbbox():raise ValueError('请先涂抹有效的修改区域')
        ref=load_image(image_file(folder,s['ref'])) if s['ref'] else None
        return src,mask,ref
    def render(self,doc,abort):
        folder=self.project(doc['project'])
        s=doc['settings']
        check_settings(s)
        # Legacy jobs contain the old external port. Always use our current child, including on retry.
        doc.pop('port',None)
        out=self.comfy.run(*self.inputs(folder,s),s,abort=abort)[0]
        if abort():raise InterruptedError()
        name=ident(doc['version'])
        dest=image_file(folder,name)
        temp=dest.with_suffix('.tmp')
        temp.write_bytes(png(out))
        temp.replace(dest)
        self.write(folder/'versions'/(name+'.json'),dict(id=name,time=time.time(),settings=s,parent=s['base']))
        return str(dest)
    def prompts(self,op,a):
        rows=self.read(self.library,[])
        if op=='prompts':return rows
        if op=='removePrompt':
            rows=[r for r in rows if r['id']!=a['id']]
        else:
            prompt=a['text'].strip()
            if not prompt:raise ValueError('请输入提示词')
            row=dict(id=a.get('id') or key(),text=prompt[:4000],time=time.time(),favorite=bool(a.get('favorite')),
                     name=a.get('name','')[:80],group=a.get('group','')[:40],raw=a.get('raw','')[:4000])
            rows=[row]+[r for r in rows if r['id']!=row['id']]
            history=[r for r in rows if not r['favorite']]
            rows=[r for r in rows if r['favorite'] or r in history[:300]]
        self.write(self.library,rows)
        return rows
    def call(self,a):
        op=a['op']
        if op=='models':
            if a.get('imageModels'):self.configure(a,models_only=True)
            root=self.studio.engine.image_models
            return dict(path=str(root or ''),files=image_inventory(root))
        if op=='settings':return self.settings()
        if op=='configure':return self.configure(a)
        if op=='test':return self.vision.optimize(test=True)
        if op=='check':return self.comfy.check(a.get('passive',False))
        if op=='optimize':return self.vision.optimize(a['ticket'])
        if op in ('prompts','savePrompt','removePrompt'):return self.prompts(op,a)
        if op=='projects':
            items=[{**self.read(p),'stamp':(p.parent/'draft.json').stat().st_mtime} for p in self.root.glob('*/project.json') if (p.parent/'draft.json').exists()]
            return sorted(items,key=lambda p:p['stamp'],reverse=True)
        if op=='open':
            pid=a.get('project') or self.read(self.root/'recent.json')
            return self.opened(self.project(pid)) if pid else None
        if op=='deselect':
            recent=self.root/'recent.json'
            if self.read(recent)==ident(a['project']):self.write(recent,'')
            return
        if op in ('import','ref','mask'):
            im=data_image(a['data']) if a.get('data') else load_image(a['path'])
            if op=='import':
                pid=key()
                folder=self.root/pid
                folder.mkdir(parents=True)
                (folder/'original.png').write_bytes(png(im))
                name=Path(a.get('name') or a.get('path') or '粘贴图片').stem[:100]
                self.write(folder/'project.json',dict(id=pid,name=name,width=im.width,height=im.height))
                opts=self.studio.opts
                self.write(folder/'draft.json',dict(DEFAULTS,edge=opts.get('imageEdge',768),
                    hide=not opts.get('imageReference',True),chain=opts.get('imageChain',True),
                    retryLock=opts.get('retryLock',True)))
                return self.opened(folder)
        folder=self.project(a['project'])
        if op=='versions':return self.versions(folder)
        if op=='removeVersion':
            reset=self.studio.remove_image_version(folder.name,ident(a['id']))
            return dict(reset=reset,versions=self.versions(folder))
        if op=='ref':return self.save_asset(folder,im)
        if op=='mask':
            info=self.read(folder/'project.json')
            if im.size!=(info['width'],info['height']):raise ValueError('遮罩尺寸必须与底图一致')
            return mask_uri(im.getchannel('A') if im.mode=='RGBA' and im.getchannel('A').getextrema()[0]<255 else im.convert('L'))
        if op=='asset':
            p=image_file(folder,a['id'])
            if a.get('mask'):
                with Image.open(p) as im:return mask_uri(im.convert('L'))
            return str(p)
        if op=='export':
            p=Path(a['path'])
            if p.suffix.lower()!='.png' or p.resolve().is_relative_to(self.root.resolve()):
                raise ValueError('请在图像工程目录以外另存为 PNG')
            src=image_file(folder,a['id'])
            p.write_bytes(src.read_bytes())
            return str(p)
        if op=='save':
            values=a['settings']
            s={k:values.get(k,v) for k,v in DEFAULTS.items()}
            if 'maskData' in a:
                mask=data_image(a['maskData']).getchannel('A')
                s['mask']=self.save_asset(folder,mask) if mask.getbbox() else ''
            self.write(folder/'draft.json',s)
            return s['mask']
        s={**DEFAULTS,**self.read(folder/'draft.json',{})}
        if op in ('preview','submit') and self.studio.needs_start():
            raise ValueError('已设置手动启动，请先点击「启动并检测」启动内嵌引擎')
        if op=='preview':
            check_settings({**s,'prompt':'preview','seed':''})
            ims=self.comfy.run(*self.inputs(folder,s),s,preview=True,abort=lambda:self.studio.exit)
            return self.vision.prepare(ims,s)
        if op=='submit':
            reroll=a.get('reroll')
            draft=s
            if reroll:
                v=self.read(folder/'versions'/(ident(reroll)+'.json'))
                if not v:raise ValueError('请先选中一个已生成的版本')
                s=v['settings']
                if not draft['retryLock'] and draft['prompt'].strip():
                    for k in ('prompt','memory','locked','raw','candidate','revision','model'):
                        s[k]=draft[k]
            check_settings(s)
            self.inputs(folder,s)
            if reroll:
                s['seed']=(int(s['seed'])+1+secrets.randbelow(2**53-1))%(2**53)
            elif s['seed']=='':s['seed']=secrets.randbelow(2**53)
            else:s['seed']=int(s['seed'])
            if not reroll or (not draft['retryLock'] and draft['prompt'].strip()):
                keep=[k['text'] for k in s['memory'] if k['on']]
                s['inputPrompt']=s['prompt']
                if keep:s['prompt']=s['prompt'].strip()+'\n保持不变的特征包括'+'、'.join(keep)+'。'
            info=self.read(folder/'project.json')
            doc=dict(mode='image',name=info['name']+' · 局部编辑',project=folder.name,version=key(),settings=s)
            jid=self.studio.enqueue(doc,1)
            return dict(job=jid,seed=s['seed'],version=doc['version'])
        raise ValueError('未知图像编辑操作')
