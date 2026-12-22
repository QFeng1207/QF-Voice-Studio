"""Build the small, anonymous community reader. No local library or account files."""
from pathlib import Path
import base64,hashlib,json,re
root=Path(__file__).resolve().parents[2]
ui=root/'src/ui'
config=json.loads((root/'src/community.json').read_bytes())
url=config['url'].rstrip('/')
assert url=='https://sdohtyjtouosncrcriap.supabase.co' and re.fullmatch(r'sb_publishable_[\w-]+',config['publishable'])
text=Path(__file__).with_suffix('.html').read_text(encoding='utf8')
scene=(ui/'community.js').read_text(encoding='utf8').split('return \x60<svg class="scene"',1)[1].split('</svg>',1)[0]
scene='<svg class="scene"'+scene.replace('$'+'{rays}','').replace('$'+'{glints}','')+'</svg>'
assert '$'+'{' not in scene
b64=lambda raw:base64.b64encode(raw).decode('ascii')
text=text.replace('@@SCENE@@',scene).replace('@@BRAND@@',b64((ui/'brand.png').read_bytes())).replace('@@URL@@',url).replace('@@KEY@@',config['publishable'])
script=text.split('<script>')[1].split('</script>')[0]
text=text.replace('@@HASH@@',b64(hashlib.sha256(script.encode()).digest()))
assert '@@' not in text and text.count('sb_publishable_')==1
assert all(s not in text for s in ['secret_','service_role','community-device','dpapi','community-accounts','Authorization','C:\\','E:\\'])
out=root/'build/community-reader/QF-Voice-Studio.html'
out.parent.mkdir(exist_ok=True,parents=True)
out.write_bytes(text.encode())
print(out,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())
