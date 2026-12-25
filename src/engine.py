"""Private ComfyUI child. Only the process created by this instance is controlled."""
import os, json, time, shutil, subprocess, threading, socket, uuid, urllib.request, urllib.error
from pathlib import Path
APP=Path(__file__).resolve().parent
HIDDEN=0x08000000
MODELS={'int8':'int8 hybrid (recommended)','bf16':'bf16 (best quality)'}
NODES=['ComfyUI-Breeze-TTS-2','ComfyUI-Drama3','comfyui-yzytalk','ComfyUI-Easy-Use','comfyui-pixaroma','ComfyUI-KJNodes']
IMAGE_NODES='comfyui-inpaint-cropandstitch'
def run(args,**kw):
    p=subprocess.run(args,creationflags=HIDDEN,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,**kw)
    if p.returncode: raise ValueError(p.stderr.decode('utf-8','replace')[-500:] or f'组件退出 {p.returncode}')
    return p.stdout
def gpu():
    try:
        info=run(['nvidia-smi','--query-gpu=name,driver_version,memory.free,memory.total,utilization.gpu','--format=csv,noheader,nounits','-i','0'],timeout=8).decode().splitlines()[0].split(', ')
        return dict(name=info[0],driver=info[1],free=int(info[2]),total=int(info[3]),load=int(info[4]))
    except Exception:return {}
def node(kind,**inputs):
    return dict(class_type=kind,inputs=inputs)
class Engine:
    def __init__(self,data,models,base=APP/'engine',port=0,paths=None):
        self.base=Path(base)
        self.py=self.base/'python_embeded/python.exe'
        self.data=Path(data)
        self.models=Path(models).resolve()
        self.image_models=None
        self.preferred=int(port)
        self.port=0
        paths=paths or {}
        self.cache=paths.get('cache',self.data/'cache')
        self.log=paths.get('logs',self.data/'logs')/'engine.log'
        self.inbox=self.cache/'in'
        self.out=self.cache/'out'
        self.user=paths.get('workflows',self.data/'workflows')
        self.proc=None
        self.lock=threading.RLock()
        self.state='未启动'
        self.lastmodel=''
        self.http=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        self.closed=False
        for p in (self.inbox,self.out,self.user,self.log.parent,self.cache/'temp'):
            p.mkdir(exist_ok=True,parents=True)
    def status(self):
        if self.proc and self.proc.poll() is not None and self.state=='已就绪':
            self.state='引擎已退出，请查看日志'
        return self.state
    @property
    def url(self):return f'http://127.0.0.1:{self.port}'
    def api(self,path,payload=None,timeout=20):
        body=None if payload is None else json.dumps(payload).encode()
        req=urllib.request.Request(self.url+path,data=body,headers={'Content-Type':'application/json'})
        try:
            with self.http.open(req,timeout=timeout) as r:
                return json.loads(r.read() or b'{}')
        except urllib.error.HTTPError as e:
            raise ValueError('引擎拒绝请求 '+e.read().decode('utf8','replace')[:600]) from e
    def start(self):
        with self.lock:
            if self.closed:raise InterruptedError()
            if self.status()=='已就绪':return
            if not self.py.is_file():raise ValueError('运行环境未安装，请在设置中导入或下载运行环境')
            with socket.socket() as sock:
                sock.bind(('127.0.0.1',self.preferred))
                self.port=sock.getsockname()[1]
            cfg=self.cache/'model_paths.yaml'
            paths={'qf':{k:str(self.models/k) for k in ('breezetts2','asr')}}
            if (APP/'image_nodes'/IMAGE_NODES/'__init__.py').is_file():
                paths['qf']['custom_nodes']=str(APP/'image_nodes')
            if self.image_models:
                paths['qf_images']={k:str(self.image_models/k) for k in ('diffusion_models','text_encoders','vae')}
                paths['qf_images']['is_default']=True
            cfg.write_text(json.dumps(paths,ensure_ascii=False),encoding='utf8')
            cmd=[self.py,'-s','-B','ComfyUI/main.py','--listen','127.0.0.1','--port',str(self.port),
                '--disable-auto-launch','--offline','--disable-metadata','--input-directory',self.inbox,'--output-directory',self.out,
                '--temp-directory',self.cache/'temp','--user-directory',self.user,'--extra-model-paths-config',cfg,
                '--disable-all-custom-nodes','--whitelist-custom-nodes',*NODES,IMAGE_NODES]
            env=dict(os.environ,PYTHONUTF8='1',PYTHONIOENCODING='utf8',HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',
                HF_HUB_DISABLE_TELEMETRY='1',DO_NOT_TRACK='1',PATH=str(APP/'ffmpeg/bin')+';'+str(self.base/'rubberband')+';'+os.environ['PATH'])
            self.state='启动中'
            try:
                with self.log.open('ab') as h:
                    self.proc=subprocess.Popen(cmd,cwd=self.base,env=env,stdin=subprocess.DEVNULL,stdout=h,stderr=h,creationflags=HIDDEN)
                for _ in range(500):
                    if self.closed:raise InterruptedError()
                    if self.proc.poll()!=None:raise RuntimeError('引擎启动失败，退出码 '+str(self.proc.returncode)+'，请查阅引擎日志')
                    try:
                        if 'system' in self.api('/system_stats',timeout=2):
                            self.state='已就绪'
                            return
                    except OSError:pass
                    time.sleep(.35)
                raise TimeoutError('引擎启动超时，请查看日志')
            except Exception:
                self.stop()
                self.state='启动失败'
                raise
    def stop(self):
        with self.lock:
            if self.proc and self.proc.poll() is None:
                self.proc.terminate()
                self.proc.wait(timeout=12)
            self.state='未启动'
            self.proc=None
            self.lastmodel=''
    def free(self):
        if self.status()=='已就绪': self.api('/free',{'unload_models':True,'free_memory':True})
        self.lastmodel=''
    def execute(self,graph,abort,output='9'):
        self.start()
        if abort():raise InterruptedError()
        uid=self.api('/prompt',{'prompt':graph,'client_id':'qf-'+uuid.uuid4().hex})['prompt_id']
        for _ in range(10800):
            if abort():
                self.api('/queue',{'delete':[uid]})
                self.api('/interrupt',{'prompt_id':uid})
                raise InterruptedError()
            if self.proc.poll() is not None:raise RuntimeError('引擎退出，请查阅日志或释放显存后重试')
            result=self.api('/history/'+uid).get(uid)
            if result:
                if result['status']['status_str']!='success':
                    errors=[m.get('exception_message','推理中止') for kind,m in result['status']['messages'] if kind.startswith('execution_error')]
                    raise ValueError((' '.join(errors) or '推理被中止')[-800:])
                return result['outputs'] if output is None else result['outputs'][output]
            time.sleep(.35)
        raise TimeoutError('本机引擎推理超时')
    def render(self,doc,row,ref=None,prev=None,abort=lambda:False):
        mode=doc['mode']
        model='asr' if mode=='asr' else doc['model']
        self.start()
        if self.lastmodel and model!=self.lastmodel:self.free()
        self.lastmodel=model
        g={}
        uploads=[]
        def load(key,path):
            path=Path(path)
            dest=self.inbox/(uuid.uuid4().hex+path.suffix)
            shutil.copyfile(path,dest)
            uploads.append(dest)
            g[key]=node('LoadAudio',audio=dest.name)
            return [key,0]
        try:
            if mode=='asr':
                g['1']=node('Qwen3ASRLoader',model_name='qwen3_asr_0.6b_bf16.safetensors')
                g['2']=node('Qwen3ASRTranscribe',model=['1',0],audio=load('3',ref['file']),language='auto',context='',max_new_tokens=4096)
                g['9']=node('PreviewAny',source=['2',0])
                return ''.join(self.execute(g,abort)['text']).strip()
            g['1']=node('BreezeTTS2LoadModel',model=MODELS[model],dtype='auto',device='auto',attention='auto',decode_mode=doc.get('decode','cuda_graphs'),download_if_missing=False)
            inputs=dict(text=row['text'],breeze_model=['1',0],cfg_scale=4.,max_new_tokens=1500,temperature=.9,top_k=50,top_p=1.,
                repetition_penalty=1.1,depth_temperature=.9,depth_top_k=50,depth_top_p=1.,seed=int(doc.get('seed',1)))
            instruction=row.get('emotion') or doc.get('instruction','')
            if mode=='design':
                kind='BreezeTTS2VoiceDesign'
                inputs['instruction']=instruction
            else:
                if not ref or not ref.get('text','').strip():raise ValueError('请先为音色填写转录文本，或执行自动转录')
                inputs.update(reference_audio=load('3',ref['file']),reference_text=ref['text'])
                if prev and mode=='advanced':
                    g['5']=node('AudioConcat',audio1=['3',0],audio2=load('4',prev['audio']),direction='after')
                    inputs.update(reference_audio=['5',0],reference_text=ref['text']+','+prev['text'])
                if mode=='basic' or mode=='multi' and not instruction:
                    kind='BreezeTTS2VoiceClone'
                    inputs['cfg_scale']=1.
                else:
                    kind='BreezeTTS2VoiceDirection'
                    inputs.update(instruction=instruction,stitch_reference='none')
            g['2']=node(kind,**inputs)
            g['9']=node('SaveAudioAdvanced',filename_prefix='QF_'+uuid.uuid4().hex,format='flac',audio=['2',0])
            result=self.execute(g,abort)
            item=result['audio'][0]
            p=(self.out/item.get('subfolder','')/item['filename']).resolve()
            if not p.is_relative_to(self.out.resolve()) or not p.is_file():raise ValueError('引擎未返回有效音频')
            return p
        finally:
            for f in uploads:f.unlink(missing_ok=True)
