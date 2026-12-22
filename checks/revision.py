"""Isolated regression tests for history, voice versions and old projects."""
import copy, logging, tempfile
from unittest.mock import patch
from pathlib import Path
import studio, audio

source=Path.cwd()/'checks/verified/QF-Voice-Studio试听.wav'
with tempfile.TemporaryDirectory(dir=Path.cwd()/'build') as temp:
    root=Path(temp)
    config=root/'settings.json'
    studio.write(config,dict(root=str(root),autoASR=False,boot='manual'))
    s=studio.Studio(config)
    try:
        a=s.add(source,'鸣潮_菲比','第一条','鸣潮_菲比','鸣潮')
        b=s.add(source,'普通','第二条','鸣潮_菲比','鸣潮')
        c=s.add(source,'第三条','测试','鸣潮_菲比','鸣潮')
        oldpath=Path(b['file'])
        s.edit_sample(b['id'],default=True)
        doc=dict(name='独立工程',mode='multi',voice=b['id'],text='菲比：好。\n鸣潮_菲比：好。',model='int8')
        doc['rows']=s.call('parse',{'doc':doc})
        assert [x['voice'] for x in doc['rows']]==[b['id'],b['id']]
        project=Path(s.save(copy.deepcopy(doc)))
        portable=Path(s.save(copy.deepcopy(doc),portable=True))
        old=studio.open_project(project,root)
        assert all(x['sample']['file']==str(oldpath) for x in old['rows'])
        for invalid in ['  ','字'*81]:
            try:s.call('editSample',dict(id=b['id'],name=invalid))
            except ValueError:pass
            else:raise AssertionError('invalid reference name saved')
        lib=s.call('editSample',dict(id=b['id'],name='  温柔  '))
        assert lib['samples'][1]['name']=='温柔' and lib['samples'][1]['originalName']==b['name']
        assert studio.read(s.library)==lib and lib['roles'][0]['default']==b['id']
        linked=studio.open_project(Path(s.save(copy.deepcopy(old))),root)
        assert linked['reference']['name']=='温柔' and all(r['sample']['name']=='温柔' for r in linked['rows'])
        assert old['reference']['name']==b['name'] and oldpath.is_file()
        restored=s.call('editSample',dict(id=b['id'],name=b['name']))['samples'][1]
        assert restored['name']==b['name'] and not restored['customName']
        print('PASS sample renaming, reset, validation, library persistence and linked project names')
        before=s.library.read_bytes()
        try:s.edit_sample(b['id'],file=str(root/'missing.wav'),name='不应保存')
        except ValueError:pass
        else:raise AssertionError('missing file accepted')
        assert s.library.read_bytes()==before
        clip=audio.trim(source,root,0,1,False)
        s.edit_sample(b['id'],file=clip,name='轻声',text='新的样本')
        item=s.lib['samples'][1]
        assert item['file']!=str(oldpath) and item['id']==b['id'] and item['name']=='轻声'
        assert audio.inspect(item['file'])['duration']==1 and audio.inspect(oldpath)['duration']>4
        assert s.lib['samples'][0]==a and s.lib['samples'][2]==c
        assert studio.sample(old['rows'][0],old,s.lib)['file']==str(oldpath)
        assert studio.sample(doc['rows'][0],doc,s.lib)['file']==item['file']
        print('PASS independent second/third sample, failed replace atomic, distinct recording and old project')
        # An earlier transcription may finish after the user has swapped audio.
        oldrow=copy.deepcopy(old['rows'][0])
        s.edit_sample(b['id'],text=oldrow['sample']['text'])
        s.engine.render=lambda *args:'不应覆盖新录音'
        s.meter={}
        s.process(901,dict(mode='asr',rows=[oldrow],completed=[]))
        assert s.lib['samples'][1]['text']==oldrow['sample']['text']
        assert studio.role_names({'roles':s.lib['roles']+[dict(group='乙',name='乙_菲比',default='other')]})['菲比']==''
        print('PASS stale ASR ignored and ambiguous short names require manual assignment')
        manual=dict(name='角色分配',mode='srt',routing='manual',voice=b['id'],text='1\n00:00:00,000 --> 00:00:03,000\n菲比：出发。\n\n2\n00:00:03,000 --> 00:00:05,000\n旁白：再见。',cast={'旁白':c['id']})
        manual['rows']=s.call('parse',{'doc':manual})
        assert [r['voice'] for r in manual['rows']]==['',c['id']]
        reopened=studio.open_project(Path(s.save(copy.deepcopy(manual))),root)
        assert 'sample' not in reopened['rows'][0] and reopened['rows'][1]['sample']['id']==c['id']
        assert reopened['reference']['id']==b['id']
        print('PASS manual SRT keeps unmapped speaker empty and explicit mapping assigned after save')
        reopened['rows'][0].update(voice=a['id'],sample=a,assigned=True)
        calls=[]
        s.engine.render=lambda doc,row,ref,*args:(calls.append(ref['id']),source)[1]
        for job,mode,refs in [(902,'single',[b['id'],b['id']]),(903,'manual',[a['id'],c['id']])]:
            calls.clear()
            s.process(job,dict(copy.deepcopy(reopened),routing=mode,completed=[]))
            assert calls==refs,(calls,refs)
        print('PASS single SRT delivers shared reference twice and manual delivers original IDs to renderer')
        for ref,expected in [(b,a['id']),(a,c['id']),(c,'')]:
            s.edit_sample(ref['id'],remove=True)
            assert s.lib['roles'][0]['default']==expected
        assert oldpath.is_file() and not studio.open_project(portable,root)['missing']
        fresh=s.add(source,'重新追加','恢复','鸣潮_菲比','鸣潮')
        assert len(s.lib['roles'])==1 and s.lib['roles'][0]['default']==fresh['id']
        print('PASS default fallback, empty role reuse, retained old audio and portable project')
        # Seed a pre-upgrade queue and simulate a restart with a legacy table.
        s.db.execute('DROP TABLE job_sequence')
        s.db.executemany("INSERT INTO jobs(id,state,name,mode,doc) VALUES(?,?,'test','basic','{}')",
                         [(i,('done','failed','cancelled')[i%3]) for i in range(1,305)])
        s.close()
        s=studio.Studio(config)
        with s.lock:
            live=['working','queued','paused','pausing','cancelling','interrupted']
            s.db.executemany("INSERT INTO jobs(id,state) VALUES(?,?)",enumerate(live,401))
            status=s.status()
            assert status['historyCount']==304 and len(status['jobs'])==256
            assert len(s.status(500)['jobs'])==310
            assert s.clear_history([])==0
            assert s.clear_history([1,1,2,7,401,402,403,404,405,406])==3
            selected=s.call('historyIds',{})
            assert len(selected)==301
            s.db.execute("UPDATE jobs SET state='queued' WHERE id=3")
            s.db.execute("INSERT INTO jobs(id,state) VALUES(601,'done')")
            assert s.clear_history(selected)==300
            assert s.call('historyIds',{})==[601]
            assert [r[0] for r in s.db.execute('SELECT state FROM jobs WHERE id BETWEEN 401 AND 406 ORDER BY id')]==live
            assert s.clear_history(s.call('historyIds',{}))==1
            assert s.status()['historyCount']==0 and project.is_file() and oldpath.is_file() and Path(clip).is_file()
            s.db.execute("UPDATE jobs SET state='paused'")
        assert s.db.execute("SELECT last_id FROM job_sequence").fetchone()[0]==304
        print('PASS 304 history records, 250-page boundary, empty/partial/all, all 6 unfinished states, retry and completion during confirmation')
        s.close()
        s=studio.Studio(config)
        assert len(s.status()['jobs'])==7 and s.status()['historyCount']==0 and s.lib['roles'][0]['default']==fresh['id']
        print('PASS database upgrade, restart, stable sample and job IDs')
        args=dict(id=fresh['role'],samples=[fresh['id']])
        extra=s.add(source,'第二条','测试','鸣潮_菲比','鸣潮')
        other=s.add(source,'独立样本','保留','旁白','鸣潮')
        saved=Path(s.save(dict(name='保留录音',mode='advanced',voice=fresh['id'],rows=[dict(text='测试')])))
        before=copy.deepcopy(s.lib)
        try:s.call('removeRole',args)
        except ValueError:pass
        else:raise AssertionError('unconfirmed sample removed')
        args['samples'].append(extra['id'])
        with patch.object(studio,'write',side_effect=OSError('fixture')):
            try:s.call('removeRole',args)
            except OSError:pass
            else:raise AssertionError('failed library write ignored')
        assert studio.read(s.library)==s.lib==before
        lib=s.call('removeRole',args)
        assert [r['id'] for r in lib['roles']]==[other['role']] and lib['samples']==[other]
        assert lib['groups']==before['groups'] and '菲比' not in studio.role_names(lib)
        for cmd,payload in [('removeRole',args),('library',dict(lib=before))]:
            try:s.call(cmd,payload)
            except ValueError:pass
            else:raise AssertionError('stale role update accepted')
        archived=studio.open_project(saved,root)
        assert not archived['missing'] and studio.sample({},archived,lib)['file']==fresh['file']
        assert all(Path(x['file']).is_file() for x in (fresh,extra,other))
        print('PASS role deletion is atomic, checks confirmed samples, preserves other roles, recordings and projects')
        s.edit_sample(other['id'],remove=True)
        s.call('removeRole',dict(id=other['role'],samples=[]))
        assert not s.lib['roles'] and not s.lib['samples'] and s.lib==studio.read(s.library)
        print('PASS empty role deletion, no stale role resurrection')
    finally:
        s.close()
        logging.shutdown()
