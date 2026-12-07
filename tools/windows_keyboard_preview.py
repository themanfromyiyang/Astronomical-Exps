"""Windows-only keyboard integration for the loopback development server."""
import re
import subprocess
import threading
from http.server import SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit

TOOLS = Path(__file__).resolve().parent
PANE_LOCK = threading.Lock()
SCRIPT = b'\n<script defer src="/tools/windows-keyboard.js"></script>\n'
RIDER_ORIGIN = 'http://localhost:63342'


class WindowsKeyboardPreview(SimpleHTTPRequestHandler):
    def rider_request(self):
        return (self.path == '/windows-touch-keyboard' and self.server.server_port == 18793
                and self.headers.get('Host') in ('localhost:18793', '127.0.0.1:18793')
                and self.headers.get('Origin') == RIDER_ORIGIN)

    def do_OPTIONS(self):
        if not self.rider_request() or self.headers.get('Access-Control-Request-Method') != 'POST':
            self.send_error(403)
            return
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', RIDER_ORIGIN)
        self.send_header('Access-Control-Allow-Methods', 'POST')
        self.send_header('Access-Control-Allow-Headers', 'X-Numeric-Input')
        self.end_headers()

    def send_head(self):
        self.keyboard_script = False
        return super().send_head()

    def send_header(self, name, value):
        # Stream large standalone pages normally and include the script in the
        # length for both GET and HEAD. Static files on disk remain portable.
        if name.lower() == 'content-type':
            self.keyboard_script = (
                value == 'text/html' and (getattr(self.server, 'lint_pages', False)
                                         or urlsplit(self.path).path.startswith(('/experiments/', '/previews/')))
                and 'HeadlessChrome/' not in self.headers.get('User-Agent', '')
            )
        if name.lower() == 'content-length' and getattr(self, 'keyboard_script', False):
            value = str(int(value) + len(SCRIPT))
        super().send_header(name, value)

    def copyfile(self, source, outputfile):
        if self.keyboard_script:
            prefix = source.read(4096)
            tag = re.search(br'<head(?:\s[^>]*)?>', prefix, re.I)
            if not tag:
                tag = re.search(br'<!doctype\s+html[^>]*>', prefix, re.I)
            offset = tag.end() if tag else 0
            outputfile.write(prefix[:offset] + SCRIPT + prefix[offset:])
        super().copyfile(source, outputfile)

    def do_POST(self):
        if self.path != '/windows-touch-keyboard':
            self.send_error(404)
            return
        host = self.headers.get('Host')
        rider = self.rider_request()
        show = self.headers.get('X-Numeric-Input') == 'show'
        if rider and self.headers.get('Content-Length') == '4':
            show = self.rfile.read(4) == b'show'
        if (host not in (f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}')
                or (self.headers.get('Origin') != f'http://{host}' and not rider)
                or not show):
            self.send_error(403)
            return
        try:
            with PANE_LOCK:
                subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-File',
                                str(TOOLS / 'show-touch-keyboard.ps1')],
                               creationflags=subprocess.CREATE_NO_WINDOW, check=True, timeout=8)
        except (OSError, subprocess.SubprocessError):
            self.send_error(503)
            return
        self.send_response(204)
        if rider:
            self.send_header('Access-Control-Allow-Origin', RIDER_ORIGIN)
        self.end_headers()
