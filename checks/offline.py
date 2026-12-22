from studio import *
import tempfile,wave,os,traceback,threading
temp=tempfile.TemporaryDirectory(dir=Path.cwd()/'checks')
root=Path(temp.name)
folder=Path.cwd()/'checks/GPU'
write(root/'settings.json',dict(root=str(root),models=sys.argv[1] if len(sys.argv)>1 else str(folder/'models'),autoASR=False))
studio=Studio(root/'settings.json')
s=studio
try:
    print('Build:',APP)
    a=Path.cwd()/'checks/verified/QF-Voice-Studio试听.wav'
    sample=s.add(a,'短句','你好','主角')
    doc=dict(name='短句试音',mode='multi',model='int8',text='主角: 1\n主角：2\n[主角]:3\n【主角】[笑]4',format='wav',speed=1,voice=sample['id'])
    doc['rows']=s.call('parse',dict(doc=doc))
    assert [r['text'] for r in doc['rows']]==['1','2','3','[笑]4']
    for i in range(12):s.save(doc,auto=True)
    assert len(s.configinfo()['recovery'])==10
    s.save(doc)
    raw=s.call('inspect',dict(file=str(a)))
    trimmed=s.call('trim',dict(file=str(a),start=.02,end=1.02,normalize=True))
    assert abs(audio.inspect(trimmed)['duration']-1)<.02
    print('PASS parse roles, backups, waveform, trim and loudness')
    s.engine.render=lambda *args:(time.sleep(.35),a)[1]
    first=s.submit(copy.deepcopy(doc))
    for i in range(100):
        if s.running:break
        time.sleep(.04)
    second=s.submit(copy.deepcopy(doc))
    third=s.submit(copy.deepcopy(doc),True)
    assert [j['id'] for j in s.status()['jobs']][:3]==[first,third,second]
    s.action(second,'cancel')
    s.action(third,'pause')
    s.action(first,'pause')
    while s.running:time.sleep(.05)
    assert s.getjob(first)['state']=='paused'
    s.db.execute("UPDATE jobs SET state='working' WHERE id=?",(first,))
    s.call('removeRole',dict(id=sample['role'],samples=[sample['id']]))
    s.close()
    s=Studio(root/'settings.json')
    assert not s.lib['roles'] and not s.lib['samples']
    queued=s.call('job',dict(id=first))
    assert all(row['sample']['id']==sample['id'] and Path(row['sample']['file']).is_file() for row in queued['rows'])
    print('PASS deleted role stays out of library after restart, queued references preserved')
    assert s.getjob(first)['state']=='interrupted' and s.getjob(second)['state']=='cancelled'
    completed=s.getjob(first)['done']
    calls=[]
    s.engine.render=lambda *args:(calls.append(1),a)[1]
    s.action(first,'resume')
    while s.getjob(first)['state'] in ('queued','working'):time.sleep(.05)
    j=s.getjob(first)
    assert j['state']=='done' and j['done']==4 and len(calls)==4-completed,dict(j)
    assert s.getjob(second)['state']=='cancelled'
    print('PASS queue order A C B, pause, restart, resume without duplicates, no cancelled job restart',completed)
    q=Path(j['output'])
    with wave.open(str(q)) as f:assert f.getframerate()==24000 and f.getnframes()>50000
    for path in (q,Path(trimmed)):
        data=run([audio.FF.parent/'ffprobe.exe','-v','error','-show_entries','format_tags:stream_tags','-of','json',path]).decode()
        assert all(t not in data.lower() for t in ['主角','prompt','workflow','instruction','参考'])
    print('PASS private metadata excluded')
finally:
    s.close()
    logging.shutdown()
    temp.cleanup()

