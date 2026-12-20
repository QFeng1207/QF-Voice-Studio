"""Installer helper. The full setup ends with the exact runtime ZIP."""
import hashlib,sys,zipfile,os,json,shutil
from pathlib import Path
from assets import APP,RUNTIME
def extract(source):
    length=RUNTIME['bytes']
    dest=APP/'engine'
    if dest.exists():raise FileExistsError('运行目录已存在')
    with source.open('rb') as f:
        f.seek(-length,os.SEEK_END)
        if hashlib.file_digest(f,'sha256').hexdigest()!=RUNTIME['sha']:raise ValueError('运行环境校验未通过')
    with zipfile.ZipFile(source) as z:
        items=z.infolist()
        if sum(i.file_size for i in items)>shutil.disk_usage(APP).free:raise OSError('磁盘可用空间不足')
        for i,item in enumerate(items):
            if not (dest/item.filename).resolve().is_relative_to(dest):raise ValueError('无效路径')
            z.extract(item,dest)
            if not i%600:print(30+int(i*68/len(items)),flush=True)
        (dest/'qf-runtime-files.txt').write_text('\n'.join(i.filename for i in items),encoding='utf8')
    if not (dest/'python_embeded/python.exe').is_file():raise ValueError('运行环境不完整')
if __name__=='__main__':
    if len(sys.argv)>1:extract(Path(sys.argv[1]))
    import psutil,studio,sqlite3
    assert (APP/'ui/index.html').is_file()
    print(99)

