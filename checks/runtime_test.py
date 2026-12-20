from studio import *
import tempfile
root=Path(tempfile.mkdtemp(dir=Path.cwd()/'checks'))
assert not (APP/'engine').exists()
s=Studio(root/'settings.json')
try:
    assert not s.status()['runtime']
    print('PASS no runtime installed yet',flush=True)
    s.call('runtime',dict(path=str(Path.cwd()/'dist/QF-Runtime-win64.zip')))
    while s.transfer.info['busy']:time.sleep(1)
    print(s.transfer.info,flush=True)
    assert s.status()['runtime']
    vals=s.diagnostics()
    for row in vals:print(*row,flush=True)
    assert all(ok for k,ok,msg in vals if k!='模型文件')
finally:s.close()

