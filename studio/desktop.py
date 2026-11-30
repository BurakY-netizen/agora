import http.server
import json
import mimetypes
import phone
import re
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import threading
import time
from urllib.parse import parse_qs, unquote, urlsplit

from studio import Studio
from workspace import StudioError

ROOT = Path(__file__).resolve().parent
ASSETS = {".html", ".htm", ".css", ".js", ".mjs", ".json", ".svg", ".png", ".jpg", ".jpeg",
          ".gif", ".ico", ".webp", ".avif", ".woff", ".woff2", ".ttf", ".mp4", ".webm"}


class LocalHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def local(self):
        return self.headers.get("Host") == self.server.server_address[0]+":" + str(self.server.server_port)

    def send(self, data, mime, policy=None, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        if isinstance(self, Preview) and self.headers.get("Origin") == "null":
            self.send_header("Access-Control-Allow-Origin", "null")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if policy:
            self.send_header("Content-Security-Policy", policy)
        self.end_headers()
        self.wfile.write(data)


class Preview(LocalHandler):
    def do_GET(self):
        if not self.local():
            return self.send_error(403)
        rel = unquote(urlsplit(self.path).path).strip("/") or "index.html"
        if any(part.startswith(".") for part in Path(rel).parts):
            return self.send_error(404)
        root = self.server.root
        path = (root / rel).resolve()
        if path.is_dir():
            path = (path / "index.html").resolve()
        if root not in path.parents or path.suffix.lower() not in ASSETS or not path.is_file():
            return self.send_error(404)
        policy = ("sandbox allow-scripts; default-src 'none'; img-src 'self' data:; "
                  "script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
                  "media-src 'self'; font-src 'self'; form-action 'none'; base-uri 'self'; "
                  "frame-ancestors " + self.server.parent_origin)
        # A sandboxed document has an opaque origin. Name its asset server
        # explicitly so WebKit can load its CSS and scripts.
        origin = "http://127.0.0.1:" + str(self.server.server_port)
        policy = policy.replace("'self'", origin)
        self.send(path.read_bytes(), mimetypes.guess_type(str(path))[0] or "application/octet-stream", policy)


class Application(LocalHandler):
    def do_GET(self):
        if not self.local():
            return self.send_error(403)
        name = urlsplit(self.path).path
        if getattr(self.server,"remote",False) and name.startswith("/view/"):
            return self.mobile_preview(name)
        if name == "/media" and not getattr(self.server, "remote", False):
            return self.media()
        if name not in ("/", "/app.js", "/style.css", "/office.js", "/office.css", "/portraits.webp", "/company.js", "/phone.js", "/ops.js", "/agora.js", "/agora.css", "/words.js"):
            return self.send_error(404)
        name = "index.html" if name == "/" else name[1:]
        path = ROOT / "ui" / name
        self.send(path.read_bytes(), mimetypes.guess_type(name)[0] + "; charset=utf-8",
                  "default-src 'self'; frame-src 'self' http://127.0.0.1:*; frame-ancestors 'none'; "
                  "object-src 'none'; base-uri 'none'; form-action 'none'")

    def media(self):
        """An image or video a task produced, for the Outputs covers. Needs the session token."""
        query = parse_qs(urlsplit(self.path).query)
        if not secrets.compare_digest(query.get("t", [""])[0], self.server.token):
            return self.send_error(403)
        file = self.server.studio.media_file(query.get("task", [""])[0], query.get("path", [""])[0])
        if not file:
            return self.send_error(404)
        data = file.read_bytes()
        mime = mimetypes.guess_type(str(file))[0] or "application/octet-stream"
        match = re.match(r"bytes=(\d*)-(\d*)$", self.headers.get("Range", ""))
        if match and data:
            start = int(match[1] or 0)
            end = min(int(match[2]) if match[2] else len(data) - 1, len(data) - 1)
            if start > end:
                return self.send_error(416)
            part = data[start:end + 1]
            self.send_response(206)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, len(data)))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(len(part)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy", "default-src 'none'; sandbox")
            self.end_headers()
            self.wfile.write(part)
            return
        self.send(data, mime, "default-src 'none'; sandbox")

    def mobile_preview(self,name):
        parts=name.split("/",3)
        with self.server.lock:
            root=next((p for p,cap in self.server.previews.items() if cap==parts[2]),None)
        if root is None or len(parts)<4:
            return self.send_error(404)
        rel=Path(unquote(parts[3]) or "index.html")
        if rel.is_absolute() or any(p.startswith(".") for p in rel.parts):
            return self.send_error(404)
        file=(root/rel).resolve()
        if file.is_dir():
            file=(file/"index.html").resolve()
        if root not in file.parents or file.suffix.lower() not in ASSETS or not file.is_file():
            return self.send_error(404)
        body=file.read_bytes()
        prefix="/view/"+parts[2]+"/"
        if file.suffix.lower() in (".html",".htm",".css"):
            # Absolute static asset references must remain inside this preview.
            body=re.sub(rb"""((?:href|src|poster)\s*=\s*["']|url\(\s*["']?)/(?!/)""",
                        lambda m:m[1]+prefix.encode(),body,flags=re.I)
        origin=self.server.origin
        assets=origin+prefix
        policy=("sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' "+assets+
                "; style-src 'unsafe-inline' "+assets+"; img-src data: "+assets+"; media-src "+assets+
                "; font-src "+assets+"; frame-ancestors "+origin+"; form-action 'none'; base-uri 'none'")
        self.send(body,mimetypes.guess_type(str(file))[0] or "application/octet-stream",policy)

    def do_POST(self):
        remote=getattr(self.server,"remote",False)
        token=self.headers.get("X-Studio-Key","")
        if (not self.local() or self.path != "/action" or
                self.headers.get("Origin") != self.server.origin or
                (not remote and not secrets.compare_digest(token,self.server.token))):
            return self.send_error(403)
        try:
            length = int(self.headers["Content-Length"])
            if not 0 < length <= 200000:
                return self.send_error(413)
            payload = json.loads(self.rfile.read(length))
            method, args = payload["method"], payload.get("args", {})
            if remote and method!="pair" and not self.server.authenticated(token):
                self.send(b'{"error":"pairRequired"}',"application/json",status=401)
                return
            allowed = {"state", "settings", "example", "pick", "create", "message", "diff",
                       "apply", "answer", "stop", "login", "renew", "profile", "plan", "advance", "connection", "approveStage", "reviewStage", "marketing", "addMarketingTeam", "addCompany", "publicationText", "newProject", "reopen", "bufferChannels", "bufferConnect", "bufferReview", "bufferSend", "operations", "opsState", "importTeam", "agentMemory", "clearMemory", "schedule", "unschedule", "dequeue", "flowAuto", "startReady", "askChief", "newChiefChat", "answered", "reveal", "recheck", "library", "hire", "acceptPartial", "deliverables"}
            if remote and method=="pair":
                result=self.server.pair(args.get("code"))
            elif method in ("phoneStatus","phoneStart","phoneStop","phoneCode") and not remote:
                result=self.server.sharing(method,**args)
            elif remote and method in ("pick","login","bufferConnect"):
                raise StudioError("desktopOnly")
            elif remote and method=="windowClosed":
                result=None
            elif method == "windowClosed":
                self.server.closed_at = time.monotonic()
                result = None
            elif method == "preview":
                result = self.server.preview(**args)
            elif method in allowed:
                if method=="state":
                    if not remote:
                        self.server.closed_at=None
                    result=self.server.studio.state()
                    result["phone"]=remote
                elif "project" in payload and method not in ("settings","renew"):
                    with self.server.studio.lock:
                        if payload["project"]!=self.server.studio.data["project"]:
                            raise StudioError("staleProject")
                        result=getattr(self.server.studio,method)(**args)
                else:
                    result=getattr(self.server.studio,method)(**args)
            else:
                raise StudioError("unknown")
            body = {"result": result}
        except StudioError as err:
            body = {"error": err.code, "detail": err.detail}
        except Exception as err:
            body = {"error": "operation", "detail": str(err)}
        self.send(json.dumps(body).encode(), "application/json")


def preview_root(studio,key):
    selected=studio.find(key)["folder"] if key else studio.data["project"]
    if not selected:
        return None
    folder=Path(selected).resolve()
    for relative in ("","dist","build","public","reels"):
        root=(folder/relative).resolve()
        index=(root/"index.html").resolve()
        if (root==folder or folder in root.parents) and root in index.parents and index.is_file():
            return root
    return None


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, studio):
        super().__init__(("127.0.0.1", 0), Application)
        self.studio, self.token = studio, secrets.token_urlsafe(32)
        self.closed_at = None
        self.origin = "http://127.0.0.1:" + str(self.server_port)
        self.phone = None
        self.phone_lock=threading.RLock()
        self.previews = {}
        self.lock = threading.Lock()

    def preview(self, key=None):
        root=preview_root(self.studio,key)
        if not root:
            return None
        with self.lock:
            if root not in self.previews:
                server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Preview)
                server.root, server.parent_origin = root, self.origin
                self.previews[root] = server
                threading.Thread(target=server.serve_forever, daemon=True).start()
            return "http://127.0.0.1:" + str(self.previews[root].server_port) + "/"

    def sharing(self,method,address=None):
        with self.phone_lock:
            if method=="phoneStop":
                if self.phone:
                    self.phone.close()
                    self.phone=None
            elif method=="phoneStart" and not self.phone:
                interfaces=phone.addresses()
                if address not in interfaces:
                    raise StudioError("noNetwork")
                self.phone=phone.Companion(address,Application,self.studio)
                threading.Thread(target=self.phone.serve_forever,daemon=True).start()
            elif method=="phoneCode" and self.phone:
                self.phone.new_code()
            return self.phone.info() if self.phone else dict(url="",interfaces=phone.addresses())

    def close(self):
        if self.phone:
            self.phone.close()
        for child in self.previews.values():
            child.shutdown()
            child.server_close()
        self.shutdown()
        self.server_close()


def browser():
    paths = [Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
             Path("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge")]
    for var in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"):
        if os.environ.get(var):
            paths.extend(Path(os.environ[var]) / rel for rel in
                         ("Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"))
    return next((str(path) for path in paths if path.is_file()), None) or shutil.which("chromium")


def default_home():
    if os.environ.get("IMECE_DATA_DIR"):
        return Path(os.environ["IMECE_DATA_DIR"]).resolve()
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/local.imece.studio"
    return Path(os.environ.get("LOCALAPPDATA", Path.home())) / "Imece"


def native_backend():
    try:
        studio = Studio(default_home())
        server = Server(studio)
    except Exception as exc:
        print(json.dumps({"error": str(exc)}), flush=True)
        return
    threading.Thread(target=server.serve_forever, daemon=True).start()
    studio.start_scheduler()
    print(json.dumps({"url": server.origin + "/#" + server.token}), flush=True)
    try:
        sys.stdin.buffer.read()
    finally:
        studio.shutdown()
        server.close()


def main():
    if "--native-window" in sys.argv:
        return native_backend()
    binary = browser()
    if not binary:
        raise StudioError("Google Chrome veya Microsoft Edge gerekli. / Install Chrome or Edge.")
    studio = Studio(default_home())
    server = Server(studio)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    studio.start_scheduler()
    try:
        window = subprocess.Popen([binary, "--app=" + server.origin + "/#" + server.token,
                        "--user-data-dir=" + str(studio.home / "window"), "--no-first-run",
                        "--no-default-browser-check", "--disable-background-mode", "--window-size=1250,850"])
        while window.poll() is None:
            closed_at = server.closed_at
            if closed_at is not None and time.monotonic() - closed_at > 4:
                window.terminate()
                break
            time.sleep(0.3)
        if window.returncode not in (None, 0):
            raise StudioError("Masaüstü penceresi açılamadı. / The desktop window could not open.")
    finally:
        studio.shutdown()
        server.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        message = str(error)
        if message == "alreadyOpen":
            message = "Agora zaten açık. / Agora is already open."
        if sys.platform == "darwin":
            subprocess.run(["osascript", "-e", "on run argv", "-e",
                            'display alert "Agora" message (item 1 of argv)', "-e", "end run", message])
        else:
            import ctypes
            ctypes.windll.user32.MessageBoxW(0, message, "Agora", 16)
        sys.exit(1)

