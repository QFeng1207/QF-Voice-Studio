from assets import *
from tempfile import TemporaryDirectory
with TemporaryDirectory() as t:
    name=next(x for x in MANIFEST if x.endswith('/tokenizer_config.json'))
    info=MANIFEST[name]
    p=Path(t)/'test.json'
    source=APP/'defaults'/name
    tmp=p.with_name(p.name+'.qf.part')
    tmp.write_bytes(source.read_bytes()[:1000])
    getfile(p,info,lambda *a:None,threading.Event())
    assert valid(p,info)
    print('PASS resumed and matched SHA-256',p.stat().st_size,flush=True)
    try:getfile(p,dict(info,sha='0'*64),lambda *a:None,threading.Event())
    except ValueError as e:
        assert valid(p,info) and not tmp.exists()
        print('PASS failed checksum protected existing file',flush=True)
    else:raise AssertionError()

