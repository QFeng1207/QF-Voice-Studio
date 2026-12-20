import re, json, time, os, wave, uuid, math, shutil, tempfile
from pathlib import Path
import numpy as np
from engine import APP,run
from splitter import SplitConfig,split_text

FF=APP/'ffmpeg/bin/ffmpeg.exe'
RATE=24000
FORMATS={'wav':'pcm_s16le','flac':'flac','mp3':'libmp3lame'}
NAMES={'basic':'基础克隆','advanced':'高级克隆','multi':'多角色配音','design':'声音设计','srt':'字幕配音','asr':'转录'}
def clean(s):
    s=re.sub(r'[<>:"/\\|?*\x00-\x1f]','_',str(s)).strip('. ')[:96] or '新建工程'
    return '_'+s if re.match(r'(?i)^(con|aux|prn|nul|com\d|lpt\d)(\.|$)',s) else s
def unique(path):
    p=Path(path)
    for ix in range(1,100000):
        label=p.stem
        if label.endswith('_001'):label=label[:-4]
        x=p if ix==1 else p.with_name(label+f'_{ix:03}'+p.suffix)
        if not x.exists():return x
    raise ValueError('同名文件过多')
def stamp(seconds):
    t=round(float(seconds)*1000)
    return f'{t//3600000:02}:{t//60000%60:02}:{t//1000%60:02},{t%1000:03}'
def seconds(t):
    m=re.fullmatch(r'(\d+):([0-5]\d):([0-5]\d)[.,](\d{1,3})',t)
    if not m:raise ValueError('无法解析字幕时间 '+t)
    h,mi,s,ms=m.groups()
    return int(h)*3600+int(mi)*60+int(s)+int(ms.ljust(3,'0'))/1000
def parse(doc,roles):
    text=doc['text'].strip().lstrip('\ufeff')
    if not text:raise ValueError('请先输入台词')
    result=[]
    def add(line,**extra):
        speaker=''
        if doc['mode'] in ('multi','srt'):
            m=re.match(r'^\s*(?:【([^】]{1,40})】\s*[:：]?|\[([^\]]{1,40})\]\s*[:：]|([^:：\n]{1,32})[:：])\s*',line)
            if m:
                speaker=next(s.strip() for s in m.groups() if s)
                line=line[m.end():].strip()
        vid=doc.get('voice','')
        if speaker:
            automatic='' if doc.get('routing')=='manual' else roles.get(speaker,'')
            vid=doc.get('cast',{}).get(speaker,automatic)
        result.append(dict(text=line,role=speaker,voice=vid,speed=1,emotion='',**extra))
    if doc['mode']=='srt':
        for i,block in enumerate(re.split(r'\n\s*\n',text.replace('\r',''))):
            lines=block.strip().splitlines()
            if lines and lines[0].strip().isdigit():lines.pop(0)
            if not lines or '-->' not in lines[0]:raise ValueError(f'第 {i+1} 条时间码格式错误')
            a,b=lines.pop(0).split('-->',1)
            add('\n'.join(lines),start=seconds(a.strip()),end=seconds(b.strip().split()[0]))
    elif doc['mode']=='multi':
        for line in text.splitlines():
            if line.strip():add(line.strip())
    else:
        conf=SplitConfig(*map(int,doc.get('split',[25,50,65,85])))
        conf.validate()
        for part in split_text(text,config=conf,lang=doc.get('lang','ZH')):add(part)
    if not result:raise ValueError('没有可生成的内容')
    return result
def read_audio(file,filters=None):
    p=Path(file)
    if not p.is_file() or p.suffix.lower() not in {'.mp3','.flac','.wav','.m4a','.ogg','.aac','.opus','.wma'}:raise ValueError('音频丢失或格式不支持 '+p.name)
    args=[FF,'-v','error','-nostdin','-protocol_whitelist','file,pipe','-i',p,'-vn']
    if filters:args+=['-af',','.join(filters)]
    b=run(args+['-ar',str(RATE),'-ac','1','-f','f32le','pipe:1'])
    if not b:raise ValueError('没有有效音频')
    return np.nan_to_num(np.frombuffer(b,dtype='<f4'))
def wavefile(p,data):
    tmp=p.with_name(uuid.uuid4().hex+'.tmp')
    try:
        with wave.open(str(tmp),'wb') as f:
            f.setparams((1,2,RATE,0,'NONE',''))
            for i in range(0,len(data),RATE*30):
                f.writeframes((np.clip(data[i:i+RATE*30],-1,1)*32767).astype('<i2').tobytes())
        tmp.replace(p)
    finally:tmp.unlink(missing_ok=True)
def convert(p,target,fmt):
    if fmt not in FORMATS:raise ValueError('请选择 WAV、FLAC 或 MP3')
    target=unique(target.with_suffix('.'+fmt))
    if fmt=='wav':shutil.copyfile(p,target)
    else:
        temp=target.parent/(uuid.uuid4().hex+'.'+fmt)
        try:
            run([FF,'-nostdin','-v','error','-i',p,'-map_metadata','-1','-map_chapters','-1','-vn','-c:a',FORMATS[fmt],'-metadata','comment=Generated with QF Voice Studio / Breeze TTS 2',temp])
            temp.rename(target)
        finally:temp.unlink(missing_ok=True)
    return str(target)
def adjust(file,row,doc):
    speed=float(doc.get('speed',1))*float(row.get('speed',1))
    if not .25<=speed<=4:raise ValueError('语速越界')
    raw=read_audio(file)
    limit=0
    if doc['mode']=='srt':
        length=float(row['end'])-float(row['start'])
        if length<=0 or length>86400:raise ValueError('字幕时间无效')
        limit=round(length*RATE)
        ratio=len(raw)/limit
        if doc.get('align')=='strict':speed=max(speed,ratio)
        elif doc.get('align','smart')=='smart':speed=max(speed,min(1.3,ratio))
    if speed>8:raise ValueError('字幕太短，请调整时间或台词')
    if speed!=1:
        def tempo(s):
            a=[]
            while s>2:a.append('atempo=2');s/=2
            while s<.5:a.append('atempo=0.5');s*=2
            return a+[f'atempo={s}']
        raw=read_audio(file,tempo(speed))
        if limit and doc.get('align')=='strict' and len(raw)>limit:
            raw=read_audio(file,tempo(speed*len(raw)/limit*1.02))
    if doc['mode']=='advanced':
        fade=min(len(raw)//2,round(RATE*float(doc.get('fade',70))/1000))
        pad=round(RATE*float(doc.get('pad',250))/1000)
        if not 0<=pad<=RATE*10 or fade<0:raise ValueError('静音或渐变参数越界')
        if fade:
            curve=np.sin(np.linspace(0,np.pi/2,fade))
            raw[:fade]*=curve
            raw[-fade:]*=curve[::-1]
        raw=np.pad(raw,pad)
    row['duration']=round(len(raw)/RATE,4)
    row['notice']='超出字幕 %.2f 秒，请调整语速或时间'%((len(raw)-limit)/RATE) if limit and len(raw)>limit else ('语速超过 1.5 倍' if speed>1.5 else '')
    return raw
def inspect(file):
    a=read_audio(file)
    frames=len(a)//480
    quiet=np.abs(a[:frames*480]).reshape(-1,480).max(axis=1)<.012
    bounds=np.flatnonzero(np.diff(np.r_[False,quiet,False])).reshape(-1,2)
    return dict(duration=round(len(a)/RATE,3),silence=[[round(i*.02,3),round(j*.02,3)] for i,j in bounds if j-i>=12][:300],
                peaks=[round(float(np.abs(x).max()),3) for x in np.array_split(a,min(len(a),240))])
def trim(file,folder,start,end,normalize):
    start,end=float(start),float(end)
    if not 0<=start<end:raise ValueError('裁剪范围无效')
    filters=[f'atrim=start={start}:end={end}','asetpts=PTS-STARTPTS']
    if normalize:filters.append('loudnorm=I=-16:TP=-1.5:LRA=11')
    a=read_audio(file,filters)
    out=unique(folder/(clean(Path(file).stem)+'_编辑.wav'))
    wavefile(out,a)
    return str(out)
def layout(doc):
    rows=doc['rows']
    end=0
    for row in rows:
        p=Path(row.get('audio',''))
        if not p.is_file():raise ValueError('请先生成或重新关联全部片段')
        with wave.open(str(p),'rb') as f:
            if (f.getframerate(),f.getsampwidth(),f.getnchannels())!=(RATE,2,1):raise ValueError('片段规格不兼容')
            n=f.getnframes()
        if doc['mode']=='srt':
            start=round(float(row['start'])*RATE)
            end=max(end,start+n,round(float(row['end'])*RATE))
        else:
            start=end+(round(RATE*float(doc.get('gap',.3))) if end and doc['mode']=='multi' else 0)
            end=start+n
        if start<0 or end>RATE*36000:raise ValueError('时间轴超出有效范围')
        row['pos']=start/RATE
        row['duration']=n/RATE
    if not end:raise ValueError('没有可导出的音频')
    return end
def export(doc,folder,kinds,fmt):
    rows=doc['rows']
    length=layout(doc)
    folder.mkdir(exist_ok=True,parents=True)
    title=clean(doc.get('name','工程'))
    template=doc.get('naming') or '{工程}_{类型}_{日期}_{序号}'
    name=clean(template.replace('{工程}',title).replace('{类型}',NAMES[doc['mode']]).replace('{日期}',time.strftime('%Y%m%d')).replace('{序号}','001'))
    tracks=list(dict.fromkeys(r.get('role') or '旁白' for r in rows))
    files=[]
    with tempfile.TemporaryDirectory(dir=folder) as wd:
        for who in ([None] if 'mix' in kinds else [])+(tracks if 'tracks' in kinds else []):
            mix=np.memmap(Path(wd)/'track.raw',mode='w+',shape=(length,),dtype=np.float32)
            mix[:]=0
            for r in rows:
                if who and (r.get('role') or '旁白')!=who:continue
                start=round(r['pos']*RATE)
                with wave.open(r['audio'],'rb') as f:
                    x=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2')
                mix[start:start+len(x)]+=x/32768
            peak=max(1,float(mix.max()),-float(mix.min()))
            if peak>1:mix/=peak
            p=Path(wd)/'render.wav'
            wavefile(p,mix)
            del mix
            label=clean(title+'_'+who+'_独立音轨') if who else name
            files.append(convert(p,folder/(label+'.wav'),fmt))
        if 'clips' in kinds:
            for i,r in enumerate(rows,1):
                label=clean(f"{title}_第{i:03}句_{r.get('role') or '旁白'}")
                files.append(convert(Path(r['audio']),folder/(label+'.wav'),fmt))
        if 'srt' in kinds:
            out=unique(folder/(name+'.srt'))
            with out.open('x',encoding='utf-8-sig') as f:
                for i,r in enumerate(rows,1):
                    start=r['pos']
                    stop=r['end'] if doc['mode']=='srt' else start+r['duration']
                    f.write(f"{i}\n{stamp(start)} --> {stamp(stop)}\n【{r.get('role') or '旁白'}】{r['text']}\n\n")
            files.append(str(out))
    return files
