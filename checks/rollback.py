"""Exercise both rollback and upgrades in a temporary installation, without registry writes."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os,subprocess,json
root=Path(__file__).resolve().parents[1]
src=(root/'packaging/Setup.cs').read_text(encoding='utf8')
assert src.count('if(checkOnly)throw')==1 and src.count('if(!checkOnly){')==3
src=src.replace('if(checkOnly)throw new IOException("验收目录已存在。");','')
src=src.replace('            if(!checkOnly){\n                using(var key=Registry.CurrentUser.CreateSubKey(reg))',
                '            if(checkOnly&&File.Exists(Path.Combine(backup,"fail")))throw new IOException("INJECTED_AFTER_SWAP");\n            if(!checkOnly){\n                using(var key=Registry.CurrentUser.CreateSubKey(reg))')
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
    (old/'fail').touch()
    (d/'fail.cs').write_text(src,encoding='utf-8-sig')
    exe=d/'fault.exe'
    cmd=[os.environ['WINDIR']+r'\Microsoft.NET\Framework64\v4.0.30319\csc.exe','/nologo','/target:winexe','/platform:x64','/codepage:65001','/r:System.Web.Extensions.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:Microsoft.CSharp.dll','/resource:build/client.zip,client','/out:'+str(exe),str(d/'fail.cs')]
    subprocess.run(cmd,cwd=root,check=True)
    code=subprocess.run([exe,'--verify',old],cwd=root,creationflags=0x08000000).returncode
    assert code==71,code
    assert (old/'QF Voice Studio.exe').read_bytes()==b'old-version'
    assert (old/'engine/keep').read_text()=='intact'
    print('PASS rollback of application and retained runtime after injected post-swap exception')
    (old/'fail').unlink()
    for previous in ('QF Voice Studio','QF STUDIO'):
        subprocess.run([exe,'--verify',old],cwd=root,creationflags=0x08000000,check=True)
        cfg=json.loads((old/'qf-install.json').read_bytes())
        assert cfg['name']=='QF STUDIO' and cfg['version']==json.loads((root/'src/version.json').read_bytes())['version']
        assert (old/'QF STUDIO.exe').is_file() and not (old/'QF Voice Studio.exe').exists()
        assert (old/'engine/keep').read_text()=='intact'
        assert any((safe/(previous+'.exe')).is_file() for safe in d.glob('Old.previous-*'))
        print('PASS',previous,'upgrades in place, keeps the engine and a backup')

