"""Qwen Image 2.1 local editing through the Studio-owned ComfyUI child."""
import copy, io, json, logging, time
from pathlib import Path
from tempfile import TemporaryDirectory
from PIL import Image

TEMPLATE=json.loads(Path(__file__).with_suffix('.json').read_bytes())
DEFAULT_NEGATIVE=TEMPLATE['705']['inputs']['negative_prompt']
MODELS={'685':'unet_name','675':'clip_name','676':'vae_name'}

def png(image):
    f=io.BytesIO()
    image.save(f,format='PNG',compress_level=3)
    return f.getvalue()

def read_output(path):
    with Image.open(path) as file:
        result=file.convert('RGB')
    # A preview reader can still hold a Windows file handle after decoding.
    for delay in (0,.05,.2):
        if delay:time.sleep(delay)
        try:
            path.unlink(missing_ok=True)
            break
        except PermissionError as exc:
            if getattr(exc,'winerror',None) not in (32,33):raise
    else:
        logging.warning('临时预览图仍被占用，已保留生成结果。文件名 %s',path.name)
    return result

def graph(source,ref,s,preview=False):
    g=copy.deepcopy(TEMPLATE)
    g['674']['inputs']['image']=source
    g['720']['inputs'].update(output_target_width=s['edge'],output_target_height=s['edge'],
        mask_expand_pixels=s['expand'],mask_blend_pixels=s['blend'],mask_fill_holes=s['fill'],
        context_from_mask_extend_factor=s['context'],mask_hipass_filter=s['hipass'])
    text=g['705']['inputs']
    if s['hide']:text['images.image_1']=['706',0]
    else:del g['706']
    if ref:g['687']['inputs']['image']=ref
    else:
        del g['688'],g['687'],text['images.image_2']
    if preview:
        # Use exactly the same crop and the same masked/unmasked reference as sampling.
        g={k:v for k,v in g.items() if k in ('674','720','706','687','688')}
        g['709']={'class_type':'MaskToImage','inputs':{'mask':['720',2]}}
        for key,src in (('710',text['images.image_1']),('711',['709',0]),('712',text.get('images.image_2'))):
            if src:g[key]={'class_type':'PreviewImage','inputs':{'images':src}}
    else:
        text.update(prompt=s['prompt'],negative_prompt=s['negative'])
        g['679']['inputs'].update({k:s[k] for k in ('seed','steps','cfg','denoise')})
    return g

def image_inventory(root):
    files=[]
    for k,field in MODELS.items():
        name=TEMPLATE[k]['inputs'][field]
        group={'685':'diffusion_models','675':'text_encoders','676':'vae'}[k]
        files.append(dict(group=group,name=name,ok=bool(root and (root/group/name).is_file())))
    return files

def missing_models(root):
    if not root:return ['图像模型目录尚未设置']
    return [f['group']+'/'+f['name'] for f in image_inventory(root) if not f['ok']]

def model_root(path):
    root=Path(path).expanduser().resolve()
    for sub in (root,root/'models',root/'ComfyUI'/'models'):
        if not missing_models(sub):return sub
    raise ValueError('请选绘世的 ComfyUI\\models 目录，未找到 '+'、'.join(missing_models(root)))

class Comfy:
    def __init__(self,engine):
        self.engine=engine
    def check(self,passive=False):
        e=self.engine
        if not e.py.is_file():raise ValueError('请在设置中安装或导入工作室的内嵌运行环境')
        missing=missing_models(e.image_models)
        if missing:raise ValueError('请在图像设置中选择模型目录。缺少 '+'、'.join(missing))
        if passive and e.status()!='已就绪':return ''
        e.start()
        for k in ('720','668','706','705','681','685','675','676'):
            node=TEMPLATE[k]
            name=node['class_type']
            info=e.api('/object_info/'+name).get(name)
            if not info:missing.append(name)
            elif k in MODELS:
                field=MODELS[k]
                choices=info['input']['required'][field]
                values=choices[0] if isinstance(choices[0],list) else choices[1].get('options',[])
                if node['inputs'][field] not in values:missing.append(node['inputs'][field])
        if missing:raise ValueError('内嵌引擎缺少 '+'、'.join(missing)+'，请检查运行环境或模型目录')
        return e.url
    def run(self,src,mask,ref,s,preview=False,abort=lambda:False):
        if not mask.getbbox():raise ValueError('请先涂抹需要修改的区域')
        if abort():raise InterruptedError()
        self.check()
        e=self.engine
        if not preview:
            if e.lastmodel and e.lastmodel!='image':e.free()
            e.lastmodel='image'
        local=src.convert('RGB')
        local.putalpha(mask.point(lambda n:255-n))
        # LoadImage reads from this engine's private input directory. Discard inputs on completion.
        with TemporaryDirectory(prefix='qf-image-',dir=e.inbox) as tmp:
            root=Path(tmp)
            def save(im,name):
                p=root/name
                p.write_bytes(png(im))
                return p.relative_to(e.inbox).as_posix()
            g=graph(save(local,'base.png'),save(ref.convert('RGB'),'ref.png') if ref else '',s,preview)
            outputs=e.execute(g,abort,output=None)
        result=[]
        temp=(e.cache/'temp'/'temp').resolve()
        for k,node in g.items():
            if node['class_type']!='PreviewImage':continue
            desc=outputs[k]['images'][0]
            p=(temp/desc.get('subfolder','')/desc['filename']).resolve()
            if desc.get('type')!='temp' or not p.is_relative_to(temp) or p.suffix.lower()!='.png':
                raise ValueError('内嵌引擎返回了无效的图片路径')
            result.append(read_output(p))
        if preview:
            if not result[1].getbbox():raise ValueError('裁剪后遮罩为空，请增大选区')
        else:
            im=result[0]
            if im.size!=src.size:raise ValueError('回贴尺寸与原图不一致，已保留当前版本')
            if s['strict']:im=Image.composite(im,src.convert('RGB'),mask)
            if 'A' in src.getbands():im.putalpha(src.getchannel('A'))
            result[0]=im
        return result
