from assets import *
import concurrent.futures
def test(pair):
    name,m=pair
    if not name.endswith('safetensors'):return
    req=urllib.request.Request(m['url'],headers={'Range':'bytes=0-1023','User-Agent':'QF-Voice-Studio/0.1'})
    try:
        with urllib.request.urlopen(req,timeout=22) as r:
            block=r.read(1024)
            with (Path('checks/GPU/models')/name).open('rb') as f:assert f.read(1024)==block
            print(name,r.status,r.getheader('Content-Range'),len(block),'PASS',flush=True)
    except Exception as ex:print(name,str(ex)[:135],flush=True)
with concurrent.futures.ThreadPoolExecutor(4) as ex:list(ex.map(test,MANIFEST.items()))

