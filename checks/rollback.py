"""Inject an exception right after the real directory swap in an isolated setup build."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os,subprocess
root=Path(__file__).resolve().parents[1]
src=(root/'packaging/Setup.cs').read_text(encoding='utf8')
assert src.count('if(checkOnly)throw')==1 and src.count('if(!checkOnly){')==2
src=src.replace('if(checkOnly)throw new IOException("验收目录已存在。");','')
src=src.replace('            if(!checkOnly){\n                if(desktop)', '            if(checkOnly)throw new IOException("INJECTED_AFTER_SWAP");\n            if(!checkOnly){\n                if(desktop)')
src=src.replace('if(Directory.Exists(path))throw new IOException("请选择新目录");','')
src=src.replace('Console.Error.WriteLine(ex.ToString());return 1;', 'return ex.Message=="INJECTED_AFTER_SWAP"?71:1;')
assert src.count('INJECTED_AFTER_SWAP')==2
with TemporaryDirectory(dir=root/'checks') as work:
    d=Path(work)
    old=d/'Old'
    old.mkdir()
    (old/'QF Voice Studio.exe').write_bytes(b'old-version')
    (old/'qf-install.json').write_text('{"name":"QF Voice Studio"}')
    (old/'engine').mkdir()
    (old/'engine/keep').write_text('intact')
    (d/'fail.cs').write_text(src,encoding='utf-8-sig')
    exe=d/'fault.exe'
    cmd=[os.environ['WINDIR']+r'\Microsoft.NET\Framework64\v4.0.30319\csc.exe','/nologo','/target:winexe','/platform:x64','/codepage:65001','/r:System.Web.Extensions.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:Microsoft.CSharp.dll','/resource:build/client.zip,client','/out:'+str(exe),str(d/'fail.cs')]
    subprocess.run(cmd,cwd=root,check=True)
    code=subprocess.run([exe,'--verify',old],cwd=root,creationflags=0x08000000).returncode
    assert code==71,code
    assert (old/'QF Voice Studio.exe').read_bytes()==b'old-version'
    assert (old/'engine/keep').read_text()=='intact'
    print('PASS rollback of application and retained runtime after injected post-swap exception')

