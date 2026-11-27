"""An opt-in companion on a private IPv4 interface, with desktop-issued pairing codes."""
import http.server
import ipaddress
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

from workspace import StudioError

PRIVATE = tuple(ipaddress.ip_network(n) for n in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16","100.64.0.0/10"))

def private(address):
    try:
        ip=ipaddress.ip_address(address)
        return any(ip in net for net in PRIVATE)
    except ValueError:
        return False

def addresses():
    candidates=[]
    # UDP chooses the active route without transmitting a datagram.
    try:
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1",9))
            candidates.append(sock.getsockname()[0])
    except OSError:
        pass
    try:
        candidates.extend(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError:
        pass
    if sys.platform=="darwin":
        for device in ("en0","en1"):
            try:
                value=subprocess.check_output(["/usr/sbin/ipconfig","getifaddr",device],stderr=subprocess.DEVNULL,timeout=2)
                candidates.append(value.decode().strip())
            except (OSError,subprocess.SubprocessError):
                pass
    vpn=shutil.which("tailscale") or ("/Applications/Tailscale.app/Contents/MacOS/Tailscale" if Path("/Applications/Tailscale.app/Contents/MacOS/Tailscale").is_file() else None)
    if vpn:
        try:
            candidates.extend(subprocess.check_output([vpn,"ip","-4"],stderr=subprocess.DEVNULL,timeout=3).decode().splitlines())
        except (OSError,subprocess.SubprocessError):
            pass
    return list(dict.fromkeys(a for a in candidates if private(a)))


class Companion(http.server.ThreadingHTTPServer):
    daemon_threads=True
    def __init__(self,address,handler,studio):
        # A stable port lets a bookmarked phone link work after restarting sharing.
        try:
            super().__init__((address,43721),handler)
        except OSError:
            super().__init__((address,0),handler)
        self.studio=studio
        self.origin="http://"+address+":"+str(self.server_port)
        self.remote=True
        self.lock=threading.RLock()
        self.sessions={}
        self.previews={}
        self.new_code()

    def new_code(self):
        with self.lock:
            self.code=str(secrets.randbelow(100000000)).zfill(8)
            self.until=time.monotonic()+600
            self.attempts=0

    def pair(self,code):
        with self.lock:
            if self.attempts>=8 or time.monotonic()>self.until or not self.code:
                raise StudioError("codeExpired")
            self.attempts+=1
            if not isinstance(code,str) or not secrets.compare_digest(code.encode(),self.code.encode()):
                raise StudioError("wrongCode")
            self.code=""
            token=secrets.token_urlsafe(32)
            self.sessions[token]=time.monotonic()+43200
            return token

    def authenticated(self,token):
        with self.lock:
            return self.sessions.get(token,0)>time.monotonic()

    def info(self):
        with self.lock:
            return dict(url=self.origin+"/",code=self.code if self.attempts<8 and self.until>time.monotonic() else "",devices=sum(end>time.monotonic() for end in self.sessions.values()))

    def preview(self,key=None):
        from desktop import preview_root
        root=preview_root(self.studio,key)
        if not root:
            return None
        with self.lock:
            cap=self.previews.setdefault(root,secrets.token_urlsafe(24))
        return "/view/"+cap+"/"

    def close(self):
        with self.lock:
            self.sessions.clear()
            self.code=""
            self.previews.clear()
        self.shutdown()
        self.server_close()
