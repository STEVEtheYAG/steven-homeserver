from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit
from threading import Lock

import subprocess
import sys
import json
import time

APP = Path(__file__).with_name("touch_link_launcher.py")
ORIGINS = {
    "http://localhost:8099",
    "http://127.0.0.1:8099"
}

process = None
lock = Lock()

class Handler(BaseHTTPRequestHandler):
    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)

        origin = self.headers.get("Origin")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")

        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        return (
            self.headers.get("Origin") in ORIGINS
            and self.headers.get("Host") in {
                "localhost:8102", "127.0.0.1:8102"
            }
        )

    def do_GET(self):
        if self.path == "/health":
            self.reply(200, {"status": "ready"})
        else:
            self.reply(404, {"error": "Not found"})

    def do_OPTIONS(self):
        if not self.allowed():
            self.reply(403, {"error": "Forbidden"})
            return

        self.send_response(204)
        self.send_header(
            "Access-Control-Allow-Origin",
            self.headers["Origin"]
        )
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()

    def do_POST(self):
        global process

        if self.path != "/launch" or not self.allowed():
            self.reply(403, {"error": "Forbidden"})
            return

        try:
            if self.headers.get_content_type() != "application/json":
                raise ValueError()

            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096:
                raise ValueError()

            data = json.loads(self.rfile.read(size))
            url = data["url"]

            if not isinstance(url, str) or len(url) > 2048:
                raise ValueError()

            parsed = urlsplit(url)

            if (
                parsed.scheme not in ("http", "https")
                or not parsed.hostname
                or parsed.username
                or parsed.password
                or any(c.isspace() for c in url)
            ):
                raise ValueError()

        except (ValueError, KeyError, TypeError):
            self.reply(400, {"error": "Invalid website address"})
            return

        with lock:
            if process and process.poll() is None:
                self.reply(409, {"error": "Close the open website first"})
                return

            process = subprocess.Popen(
                [sys.executable, str(APP), url]
            )

            time.sleep(0.3)

            if process.poll() is not None:
                self.reply(500, {"error": "Browser launcher failed"})
                return

        self.reply(200, {"status": "opened"})

    def log_message(self, *_):
        pass

ThreadingHTTPServer(("127.0.0.1", 8102), Handler).serve_forever()
