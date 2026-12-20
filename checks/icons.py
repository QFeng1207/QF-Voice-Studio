"""Compare the native icon resources in all four executables to the approved build."""
import ctypes as c
import json
from pathlib import Path
from struct import unpack_from

k=c.WinDLL('kernel32',use_last_error=True)
ptr=c.c_void_p
def win(name,ret,*args):
    f=getattr(k,name)
    f.argtypes=args
    f.restype=ret
    return f
load=win('LoadLibraryExW',ptr,c.c_wchar_p,ptr,c.c_uint)
release=win('FreeLibrary',c.c_int,ptr)
find=win('FindResourceW',ptr,ptr,ptr,ptr)
locate=win('LoadResource',ptr,ptr,ptr)
lock=win('LockResource',ptr,ptr)
size=win('SizeofResource',c.c_uint,ptr,ptr)
def resource(lib,name,kind):
    r=find(lib,name,kind)
    if not r:return None
    return c.string_at(lock(locate(lib,r)),size(lib,r))
ico=Path('src/studio.ico').read_bytes()
count=unpack_from('<H',ico,4)[0]
frames={}
for i in range(count):
    w,h,_,_,_,depth,n,p=unpack_from('<BBBBHHII',ico,6+16*i)
    assert w==h and depth==32
    frames[w or 256]=ico[p:p+n]
assert sorted(frames)==[16,20,24,32,40,48,64,96,128,256]
version=json.loads(Path('src/version.json').read_bytes())['version']
for path in [Path('build/Studio/QF Voice Studio.exe'),Path('build/Studio/Uninstall.exe'),
             Path(f'dist/QF-Voice-Studio-{version}-Lite-x64.exe'),Path(f'dist/QF-Voice-Studio-{version}-Full-x64.exe')]:
    handle=load(str(path.resolve()),None,2)
    assert handle,path
    try:
        group=resource(handle,32512,14) or resource(handle,1,14)
        assert group and group[:6]==ico[:6],path
        for index in range(count):
            start=6+14*index
            ident=unpack_from('<H',group,start+12)[0]
            assert resource(handle,ident,3)==frames[group[start] or 256],(path,index)
        print('PASS',path.name,count,'embedded icon frames')
    finally:release(handle)
