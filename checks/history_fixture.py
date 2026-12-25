"""Create mixed task history in a fresh, isolated desktop QA profile."""
import logging, sys
from pathlib import Path
from studio import Studio, read

profile=Path(sys.argv[1]).resolve()
assert profile.parent.name.startswith('qa-') and profile.parent.parent.name=='history'
assert Path(read(profile)['root']).resolve()==profile.parent/'data'
assert not (profile.parent/'data/database/studio.db').exists()
s=Studio(profile)
try:
    names={'advanced':'旁白配音','basic':'朗读片段','multi':'多人对话','srt':'中文字幕','design':'声音设计','asr':'转录音色','image':'图片2 · 局部编辑'}
    def job(i,mode,state='done'):
        output='测试图片.png' if mode=='image' else '测试音频.wav'
        path=str(s.paths['outputs']/output) if state=='done' and mode!='asr' else ''
        return (i,state,names[mode],mode,i%90+1,path)
    rows=[job(i,'image',state) for i,state in enumerate(('failed','cancelled','done','done'),1)]
    rows.extend(job(i,list(names)[i%6]) for i in range(5,265))
    rows.extend([job(265,'image','paused'),job(266,'srt','paused')])
    s.db.executemany("""INSERT INTO jobs(id,state,name,mode,elapsed,output,done,total,doc,stamp)
        VALUES(?,?,?,?,?,?,1,1,'{}','2026-12-25 12:27:21')""",rows)
    for name in ('测试音频.wav','测试图片.png'):(s.paths['outputs']/name).write_bytes(b'keep')
    assert s.call('historyIds',dict(category='image'))==[1,2,3,4]
    assert s.call('clearHistory',dict(ids=[5,265,266],category='image'))==0
    assert s.call('clearHistory',dict(ids=[1,265,266],category='audio'))==0
    for cmd in ('status','historyIds','clearHistory'):
        try:s.call(cmd,dict(category='other',**({'ids':[1]} if cmd=='clearHistory' else {})))
        except ValueError:pass
        else:raise AssertionError('unknown category accepted')
    print('PASS category guard on reads and clears, including mixed and unfinished IDs')
finally:
    s.close()
    logging.shutdown()
