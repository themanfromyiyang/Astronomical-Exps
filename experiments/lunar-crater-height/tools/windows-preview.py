"""Serve the lunar experiment with Windows touch keyboard support on loopback."""
import argparse
import os
import subprocess
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ENTRY = "/experiments/lunar-crater-height/"
PANE_LOCK = threading.Lock()


class LunarPreview(SimpleHTTPRequestHandler):
    def send_head(self):
        target = Path(self.translate_path(self.path)).resolve()
        if not any(target.is_relative_to(base) for base in (HERE.parent, ROOT / "shared")):
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/":
            self.send_response(302)
            self.send_header("Location", ENTRY)
            self.end_headers()
        elif unquote(url.path).endswith("/月球环形山影长测量实验(2).html") and not url.query:
            self.send_response(302)
            self.send_header("Location", url.path + "?windows-keyboard=1")
            self.end_headers()
        elif url.path.startswith((ENTRY, "/shared/")) and ".." not in unquote(url.path).replace(chr(92), "/").split("/"):
            super().do_GET()
        else:
            self.send_error(404)

    def do_POST(self):
        origin = f"http://127.0.0.1:{self.server.server_port}"
        if self.path != "/lunar-touch-keyboard":
            self.send_error(404)
            return
        if (self.headers.get("Host") != origin[7:] or self.headers.get("Origin") != origin
                or self.headers.get("X-Lunar-Input") != "show"):
            self.send_error(403)
            return
        try:
            with PANE_LOCK:
                subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-File",
                                str(ROOT / "tools" / "show-touch-keyboard.ps1")],
                               creationflags=subprocess.CREATE_NO_WINDOW, check=True, timeout=8)
        except (OSError, subprocess.SubprocessError):
            self.send_error(503)
            return
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--no-open", action="store_true")
    args = parser.parse_args()
    if os.name != "nt":
        parser.error("This preview requires Windows.")
    with ThreadingHTTPServer(("127.0.0.1", args.port), partial(LunarPreview, directory=ROOT)) as server:
        url = f"http://127.0.0.1:{server.server_port}{ENTRY}"
        print(url, flush=True)
        if not args.no_open:
            webbrowser.open(url)
        server.serve_forever()
