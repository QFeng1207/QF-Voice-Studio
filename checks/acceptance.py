"""Local, deterministic checks. No real recordings or remote calls."""
from studio import *
import tempfile,zipfile,hashlib
base=Path.cwd()
with tempfile.TemporaryDirectory(dir=base/'checks') as temp:
    root=Path(temp)
    write(root/'settings.json',dict(root=str(root),autoASR=False,boot='manual'))
    source=base/'checks/verified/QF-Voice-Studio试听.wav'
    s=Studio(root/'settings.json')
    try:
        f=root/'incoming';f.mkdir()
        for i in range(9):
            shutil.copyfile(source,f/f'角色{i}.wav')
            if i!=8:(f/f'角色{i}.txt').write_text('你好。',encoding='utf8')
        result=s.scan(str(f))
        assert len(result)==9 and result[-1][1]=='缺少转录'
        s.scan(str(f),True)
        assert len(s.lib['roles'])==9 and all('跳过' in r for n,r in s.scan(str(f)))
        doc=dict(name='多角色导入',mode='multi',model='int8',text='\n'.join(f'【角色{i}】你好。' for i in range(9)),format='wav',voice=s.lib['samples'][0]['id'],rows=[])
        bundled=s.save(doc,portable=True)
        d=open_project(Path(bundled),root)
        assert len(d['rows'])==9 and len({r['voice'] for r in d['rows']})==9 and all(Path(r['sample']['file']).exists() for r in d['rows'])
        print('PASS 9-role import, missing transcript, duplicate check, portable source assets')
        d['rows']=d['rows'][:2]
        for row in d['rows']:row['audio']=str(source)
        for fmt in ('wav','mp3','flac'):
            files=audio.export(d,root,['mix','tracks','clips','srt'],fmt)
            assert len(files)==6
            for item in files[:-1]:
                data=run([audio.FF.parent/'ffprobe.exe','-v','error','-show_entries','format_tags:stream_tags','-of','json',item]).decode()
                assert not any(k in data.lower() for k in ('角色','你好','prompt','workflow','transcript','instruction','wav','reference')),data
            print('PASS no private tags',fmt)
        new=audio.export(d,root,['mix'],'wav')[0]
        assert new.endswith('_002.wav') and '001_002' not in new
        print('PASS export name increments')
        p=s.templates/'高级克隆配音.json'
        before=p.read_bytes()
        p.write_text('{"edited":true}')
        s.call('restore',dict(name=p.name))
        assert p.read_bytes()==before and (s.paths['backups']/p.name).exists()
        print('PASS workflow restore with backup')
    finally:s.close();logging.shutdown()
with zipfile.ZipFile('build/client.zip') as z:
    names=z.namelist()
    assert not any(n.startswith(('proof/','checks/','outputs/','voices/','engine/','local-models.')) for n in names)
    assert not any(n.endswith(('.safetensors','.wav','.mp3','.flac','.qfv','.db')) for n in names)
    for n in names:
        p=base/'src'/n
        if p.is_file():assert z.read(n)==p.read_bytes(),n
    print('PASS client payload, source match, no personal profiles or weights',len(names))
with zipfile.ZipFile('dist/QF-Runtime-win64.zip') as z:
    assert not any(n.endswith(('.safetensors','.ckpt','.gguf','.qfv','.db')) for n in z.namelist())
    print('PASS runtime payload, no main model weights',len(z.namelist()))
for line in Path('dist/SHA256SUMS.txt').read_text().splitlines():
    hexdigest,item=line.split()
    assert assets.sha(base/'dist'/item)==hexdigest
    print('PASS SHA-256',item)

