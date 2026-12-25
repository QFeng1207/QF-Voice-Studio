"""User-initiated vision requests. Never send source files or ComfyUI metadata."""
import json, base64, hashlib, uuid, time
from pathlib import Path
from urllib import request, parse, error
from PIL import Image, ImageDraw
from qf_link import protect
from image_workflow import png

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None

RULE=json.loads(Path(__file__).with_suffix('.json').read_bytes())
def uri(im):
    return 'data:image/png;base64,'+base64.b64encode(png(im)).decode('ascii')

def endpoint(url):
    u=parse.urlsplit(url)
    if not u.hostname or u.username is not None or u.query or u.fragment or '\\' in url or any(c.isspace() for c in url):
        raise ValueError('请填写不带密钥和查询参数的 API 基础地址')
    if u.scheme!='https' and not (u.scheme=='http' and u.hostname in ('127.0.0.1','localhost','::1')):
        raise ValueError('云端视觉服务需使用 HTTPS')
    return url if url.endswith('/chat/completions') else url+'/chat/completions'

def validate(data,has_ref):
    try:
        d=json.loads(data['choices'][0]['message']['content'])
        if set(d)!=set(('status','prompt','question')) or any(type(v)!=str for v in d.values()):raise ValueError
        p=d['prompt'].strip()
        q=d['question'].strip()
        if d['status']=='clarify' and not p and 0<len(q)<=500:return d
        if d['status']=='ready' and 0<len(p)<=4000 and not q and (has_ref or '<image2>' not in p):return d
    except (KeyError,IndexError,TypeError,ValueError):pass
    raise ValueError('视觉模型未返回有效的局部编辑指令，原提示词已保留')

class Vision:
    def __init__(self,path,read,write):
        self.path=path
        self.write=write
        self.cfg=dict(url='',model='',temperature=.2,tokens=1024,rule=RULE['rule'],secret='')
        self.cfg.update(read(path,{}))
        self.cfg.pop('port',None)
        self.pending=None
    def settings(self):
        return dict({k:v for k,v in self.cfg.items() if k!='secret'},hasKey=bool(self.cfg['secret']),
                    defaultRule=RULE['rule'],revision=RULE['revision'])
    def configure(self,a):
        url=a['url'].strip().rstrip('/')
        if url:endpoint(url)
        t=float(a['temperature'])
        n=int(a['tokens'])
        if not (0<=t<=2 and 128<=n<=8192):raise ValueError('请检查温度和输出长度')
        key=a.get('key','').strip()
        if key and (not url or not key.isascii() or not key.isprintable()):raise ValueError('请检查密钥或接口地址')
        secret='' if url!=self.cfg['url'] or a.get('clear') else self.cfg['secret']
        cfg=dict(url=url,model=a['model'].strip(),temperature=t,tokens=n,
                 rule=a['rule'].strip() or RULE['rule'],secret=protect(key) if key else secret)
        self.write(self.path,cfg)
        self.cfg=cfg
        self.pending=None
        return self.settings()
    def prepare(self,images,s):
        roles=['局部底图 <image1>','遮罩定位图，白色为修改范围，不传给 Qwen']
        if len(images)==3:roles.append('额外参考 <image2>')
        data=dict(用户原话=s['prompt'],参考模式='遮挡原内容' if s['hide'] else '参考原内容',
                  图片角色表=roles,生效保留项=[k['text'] for k in s['memory'] if k['on']])
        ticket=uuid.uuid4().hex
        items=[uri(im) for im in images]
        self.pending=(ticket,time.monotonic(),data,items,self.cfg)
        return dict(ticket=ticket,images=items,context=data,model=self.cfg['model'],url=self.cfg['url'])
    def optimize(self,ticket=None,test=False):
        if test:
            cfg=self.cfg
            im=Image.new('RGB',(96,96),'white')
            ImageDraw.Draw(im).ellipse([16,16,80,80],fill='red')
            items=[uri(im)]
            data={'用户原话':'将红色圆形改为绿色，保留白色背景。','图片角色表':['局部底图']}
        else:
            pending=self.pending
            self.pending=None
            if not pending or pending[0]!=ticket or time.monotonic()-pending[1]>600:
                raise ValueError('发送预览已过期，请重新确认')
            _,_,data,items,cfg=pending
        if not cfg['model'] or not cfg['url']:raise ValueError('请先在视觉模型设置中填写 API 地址和模型名称')
        url=endpoint(cfg['url'])
        content=[dict(type='text',text=json.dumps(data,ensure_ascii=False))]
        content.extend(dict(type='image_url',image_url=dict(url=i)) for i in items)
        body=dict(model=cfg['model'],temperature=cfg['temperature'],max_tokens=cfg['tokens'],
                  messages=[dict(role='system',content=cfg['rule']),dict(role='user',content=content)])
        headers={'Content-Type':'application/json'}
        if cfg['secret']:headers['Authorization']='Bearer '+protect(cfg['secret'],decrypt=True)
        req=request.Request(url,json.dumps(body,ensure_ascii=False).encode(),headers)
        try:
            with request.build_opener(NoRedirect()).open(req,timeout=75) as resp:
                result=json.loads(resp.read(1024*1024))
        except error.HTTPError as ex:
            raise ValueError('视觉服务返回 HTTP '+str(ex.code)+'，请检查地址、模型与授权') from None
        except (OSError,ValueError):
            raise ValueError('未收到视觉模型的有效响应，请检查网络和服务配置') from None
        d=validate(result,len(items)==3)
        d['revision']=RULE['revision']+'-'+hashlib.sha256(cfg['rule'].encode()).hexdigest()[:10]
        d['model']=cfg['model']
        return d
