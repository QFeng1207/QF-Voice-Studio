"""Local Windows account protection for the optional AstrBot pairing."""
import base64
import ctypes as c
from ctypes import wintypes as w


class Blob(c.Structure):
    _fields_ = [("size", w.DWORD), ("data", c.c_void_p)]


def protect(value: str, *, decrypt: bool = False) -> str:
    """Protect a locally paired key with Windows DPAPI for this user."""
    data = base64.b64decode(value, validate=True) if decrypt else value.encode("ascii")
    buf = c.create_string_buffer(data)
    src = Blob(len(data), c.addressof(buf))
    out = Blob()
    crypto = c.WinDLL("crypt32", use_last_error=True)
    crypt = crypto.CryptUnprotectData if decrypt else crypto.CryptProtectData
    crypt.argtypes = [c.POINTER(Blob), c.c_void_p, c.c_void_p, c.c_void_p,
                      c.c_void_p, w.DWORD, c.POINTER(Blob)]
    crypt.restype = w.BOOL
    if not crypt(c.byref(src), None, None, None, None, 1, c.byref(out)):
        raise c.WinError(c.get_last_error())
    try:
        raw = c.string_at(out.data, out.size)
        return (raw if decrypt else base64.b64encode(raw)).decode("ascii")
    finally:
        free = c.windll.kernel32.LocalFree
        free.argtypes = [c.c_void_p]
        free.restype = c.c_void_p
        free(out.data)
