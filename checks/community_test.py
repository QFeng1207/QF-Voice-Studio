"""Offline regression tests. Run with build/Studio/py/python.exe -B checks/community_test.py."""
import hashlib, json, logging, tempfile, uuid
from pathlib import Path
from unittest.mock import patch
import audio, community
from studio import APP, Studio, write

def rejected(fn):
    try:fn()
    except ValueError:return
    raise AssertionError('expected refusal')

def test(root):
    cfg=root/'settings.json'
    write(cfg,dict(setup=True,root=str(root),boot='manual',autoASR=False,updates='manual'))
    app=Studio(cfg)
    try:
        remote=app.community
        assert remote.call(dict(op='status'))==dict(canReview=False,games=community.GAMES,hasLocal=False)
        assert remote.call(dict(op='list',scope='posts'))==[] and not remote.key_file.exists()
        rejected(lambda:remote.call(dict(op='list',scope='review')))
        print('PASS no credentials or hidden account in clean profile')
        original=app.call('add',dict(file=str(Path('checks/verified/QF-Voice-Studio试听.wav').resolve()),name='原音',text='傍晚的海边，风慢了下来。',role='林汐'))
        args=dict(op='submit',title='林汐',author='QF',ids=[original['id']],consent=True)
        rejected(lambda:remote.call(dict(args,consent=False)))
        rejected(lambda:remote.call(dict(args,game='非法游戏')))
        with patch.object(remote,'request',return_value='posted') as send:
            for game in ('',*community.GAMES):
                assert remote.call(dict(args,game=game))=='posted'
                assert send.call_args.args[2]['game']==game
        rejected(lambda:remote.call(dict(args,ids=args['ids']*2)))
        print('PASS consent and duplicate guards')
        row,raw=community.encode(original)
        rejected(lambda:community.verify(row,raw[:-1]+bytes([raw[-1]^1])))
        assert hashlib.sha256(raw).hexdigest()==row['sha256']
        pack=dict(id=str(uuid.uuid4()),role_name='林汐',author_name='QF',game_name='鸣潮',state='approved',allow_guests=True,
                  samples=[row,dict(row,id=str(uuid.uuid4()),label='第二条')])
        def request(method,path,*args,**kwargs):
            if method=='GET':return [pack]
            assert path==community.GATEWAY and method=='POST' and args[0]['op']=='audio' and 'token' not in kwargs
            return raw
        remote.request=request
        get=dict(op='download',pack=pack['id'])
        trial=remote.fetch(row)
        trial.write_bytes(b'corrupt')
        assert remote.fetch(row).read_bytes()==raw
        print('PASS corrupt cache repaired and FLAC verified')
        artwork=(APP/'ui/brand.png').read_bytes()
        picture=dict(ext='png',nbytes=len(artwork),sha256=hashlib.sha256(artwork).hexdigest(),kind='story')
        story=dict(pack,id=str(uuid.uuid4()),art=picture,role_name='图鉴测试')
        with patch.object(community,'PAGE',1),patch.object(remote,'request',side_effect=[[pack],[story],[]]) as pages:
            result=remote.packs()
            assert [p['id'] for p in result]==[pack['id'],story['id']] and result[-1]['kind']=='story'
            assert [c.args[1].split('&offset=')[-1] for c in pages.call_args_list]==['0','1','2']
        with patch.object(remote,'request',return_value='\\x'+artwork.hex()) as get_art:
            rejected(lambda:remote.portrait(pack['id']))
            cached=Path(remote.call(dict(op='portrait',pack=story['id'])))
            assert cached.read_bytes()==artwork and get_art.call_count==1
            assert get_art.call_args.args==('GET',community.PORTRAIT+story['id'])
            saved=Path(remote.portrait(story['id'],keep=True))
            assert saved!=cached and saved.read_bytes()==artwork and get_art.call_count==1
            cached.write_bytes(b'corrupt')
            get_art.return_value='\\x'+('00'*len(artwork))
            rejected(lambda:remote.portrait(story['id']))
        print('PASS paginated public listings, lazy portrait, integrity and offline copy')
        with patch.object(audio,'wavefile',side_effect=[None,OSError('fixture')]):
            before=app.library.read_bytes()
            try:remote.call(get)
            except OSError:pass
            else:raise AssertionError('failed batch was committed')
            assert app.library.read_bytes()==before and len(app.lib['roles'])==1
        result=remote.call(dict(get,sample=row['id']))
        assert result==dict(name='林汐 · QF',added=1)
        assert app.lib['roles'][0]['default']==original['id']
        assert app.lib['roles'][1]['group']=='鸣潮' and '鸣潮' in app.lib['groups']
        item=app.lib['samples'][1]
        app.edit_sample(item['id'],name='本地改名')
        assert remote.call(get)['added']==1
        assert remote.call(get)['added']==0
        assert app.lib['samples'][1]['name']=='本地改名'
        print('PASS atomic import, same-name separation, bundle completion, local edits and deduplication')
        rejected(lambda:remote.call(dict(args,ids=[item['id']])))
        rejected(lambda:remote.call(dict(op='approve',pack=pack['id'],role='reviewer')))
        forget=dict(op='forget',pack=pack['id'],scope='posts')
        with patch.object(remote,'request',return_value=[pack]) as send:
            for scope in ('review','discover'):rejected(lambda:remote.call(dict(forget,scope=scope)))
            for state in ('approved','pending'):
                pack['state']=state
                rejected(lambda:remote.call(forget))
            assert all(c.args[2]['op']=='mine' for c in send.call_args_list)
            pack['state']='withdrawn'
            before=app.library.read_bytes()
            send.side_effect=[[pack],'removed',[]]
            assert remote.call(forget)=='removed'
            assert send.call_args.args[2]==dict(op='forget',device=remote.device(),pack=pack['id'])
            rejected(lambda:remote.call(forget))
            assert app.library.read_bytes()==before
        print('PASS all five game groups, scoped removal, stale repeat and retained copies')
        pack['state']='approved'
        pack['allow_guests']=False
        rejected(lambda:remote.call(dict(op='play',pack=pack['id'],sample=row['id'])))
        print('PASS no role switching by forged requests, resubmission or playback of non-public recordings')
        app.close()
        app=Studio(cfg)
        assert len(app.lib['samples'])==3 and all(Path(s['file']).is_file() for s in app.lib['samples'])
        for mode,prefix in [('multi',''),('srt','1\n00:00:00,000 --> 00:00:03,000\n')]:
            lines=app.call('parse',dict(doc=dict(mode=mode,text=prefix+'林汐 · QF：听见海浪。')))
            assert lines[0]['voice']==item['id']
        assert 'community-accounts' not in json.dumps(app.configinfo())
        print('PASS persisted imports, multi-speaker and SRT resolution')
        remote=app.community
        remote.collection.mkdir()
        image=remote.collection/'portrait.png'
        image.write_bytes((APP/'ui/brand.png').read_bytes())
        offline=dict(id=str(uuid.uuid4()),role_name='测试角色',game_name='原神',author_name='本机素材',
                     samples=[dict(row,id=str(uuid.uuid4()),file='test.flac')])
        write(remote.collection/'portraits.json',{'原神':{'测试角色':image.name}})
        roles=[dict(name='原神_测试角色',group='原神'),dict(name='测试角色',group='鸣潮'),
               dict(name='测试角色',group='原神',avatar='custom.png')]
        remote.portraits(roles)
        assert roles[0]['avatar']==str(image) and 'avatar' not in roles[1] and roles[2]['avatar']=='custom.png'
        write(remote.collection/'index.json',[offline])
        (remote.collection/'test.flac').write_bytes(raw)
        with patch.object(remote,'request',side_effect=AssertionError('local audio must be offline')):
            assert remote.call(dict(op='status'))['hasLocal']
            args=dict(scope='local',pack=offline['id'])
            assert remote.call(dict(args,op='list'))[0]['avatar']==str(image)
            assert remote.call(dict(args,op='download'))['added']==1
            assert app.lib['roles'][-1]['avatar']==str(image)
            assert Path(remote.call(dict(args,op='play'))).is_file()
            rejected(lambda:remote.call(dict(args,op='withdraw')))
            rejected(lambda:remote.collection_file('../outside.flac',('.flac',)))
            (remote.collection/'test.flac').write_bytes(b'invalid')
            rejected(lambda:remote.call(dict(args,op='play')))
        print('PASS offline-only game catalog, exact portrait match, playback, import and file validation')
    finally:
        app.close()
        logging.shutdown()

with tempfile.TemporaryDirectory(dir='build') as folder:test(Path(folder).resolve())
