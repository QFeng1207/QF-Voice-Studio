"""Explicit live check of the public route. Never publishes audio or uses reviewer credentials."""
import sys,tempfile,uuid,secrets
from pathlib import Path
from types import SimpleNamespace
from community import Community,GATEWAY,GAMES

if sys.argv[1:]!=['--live']:raise SystemExit('Use --live to check the configured community')
with tempfile.TemporaryDirectory(dir='build') as tmp:
    root=Path(tmp).resolve()
    visitor=Community(SimpleNamespace(config=root/'settings.json',paths={'cache':root/'cache'}))
    def denied(name,fn,expected):
        try:fn()
        except ValueError as exc:
            assert expected in str(exc),str(exc)
            print('PASS',name)
        else:raise AssertionError(name)
    assert not visitor.call({'op':'status'})['canReview']
    packs=visitor.packs()
    retired={'c2742626-53e6-4def-a7bf-1c811f4c5678','f2cc6378-6250-4bfe-b7a0-9a0eb843b21f'}
    assert not retired.intersection(p['id'] for p in packs)
    assert all(p['game_name'] in ('',*GAMES) for p in packs)
    print('PASS anonymous game query and retired examples absent, public packs',len(packs))
    denied('visitor cannot review',lambda:visitor.packs('review'),'审核权限')
    key=secrets.token_hex(32)
    pid=str(uuid.uuid4())
    assert visitor.request('POST',GATEWAY,dict(op='mine',device=key))==[]
    denied('unknown submission cannot be deleted',lambda:visitor.request('POST',GATEWAY,
        dict(op='forget',device=key,pack=pid)),'无权访问')
    denied('unknown game rejected',lambda:visitor.request('POST',GATEWAY,
        dict(op='submit',device=key,game='非法分组',consent=False)),'400')
    for sid in ('ea4499be-934e-4e8c-824e-2036654729b5','731550b2-9426-40a7-b568-879f78dfafc7','57615d59-6435-452b-88d6-0f8a1cb16b8a'):
        denied('retired sample is inaccessible',lambda:visitor.request('POST',GATEWAY,
            dict(op='audio',sample=sid),binary=True),'无权访问')
    assert not visitor.token and not visitor.key_file.exists()
    print('PASS visitor has no session or stored credentials')
