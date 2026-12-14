"""Loopback-only HTTP API and static application server."""

import json
import mimetypes
import sqlite3
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from .model import ROOT
from .service import Analytics, Saved


class AppServer(ThreadingHTTPServer):
    request_queue_size = 64
    allow_reuse_address = False

    def __init__(self, port, database, engine=None):
        super().__init__(("127.0.0.1", port), Handler)
        self.engine = engine or Analytics()
        self.saved = Saved(database)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 10

    def send(self, status, content, mime="application/json"):
        if mime == "application/json":
            content = json.dumps(
                content, separators=(",", ":"), allow_nan=False
            ).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        if status >= 400:
            self.send_header("Connection", "close")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
        )
        self.send_header(
            "Cache-Control",
            "no-store"
            if mime in ("application/json", "text/html")
            else "private, max-age=86400",
        )
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        self.dispatch("GET")

    def do_POST(self):
        self.dispatch("POST")

    def dispatch(self, method):
        try:
            host = self.headers.get("Host", "")
            origin = self.headers.get("Origin")
            if host not in (
                f"127.0.0.1:{self.server.server_port}",
                f"localhost:{self.server.server_port}",
            ):
                return self.send(403, {"error": "Only local requests are supported."})
            parts = urlsplit(self.path)
            path = unquote(parts.path)
            engine = self.server.engine
            saved = self.server.saved
            if method == "POST":
                if path not in ("/api/predict", "/api/saved"):
                    return self.send(404, {"error": "Unknown operation."})
                if origin and origin != "http://" + host:
                    return self.send(
                        403, {"error": "Open PitchIQ on its local address."}
                    )
                length = int(self.headers.get("Content-Length", "0"))
                if (
                    not 0 < length <= 4096
                    or self.headers.get_content_type() != "application/json"
                ):
                    raise ValueError
                body = json.loads(self.rfile.read(length))
                params = (body["code"], body["home"], body["away"], body["neutral"])
                prediction = engine.predict(*params)
                if path == "/api/predict":
                    return self.send(200, prediction)
                if type(body["add"]) is not bool:
                    raise ValueError
                saved.change(body["add"], *params)
                return self.send(200, saved.list())
            if path == "/api/info":
                return self.send(200, engine.info)
            if path == "/api/league":
                code = parse_qs(parts.query)["code"][0]
                return self.send(200, engine.tables[code])
            if path == "/api/saved":
                return self.send(200, saved.list())
            name = "index.html" if path == "/" else path.removeprefix("/")
            if "\\" not in name and ":" not in name and ".." not in Path(name).parts:
                for folder in ("dist", "public"):
                    root = (ROOT / "frontend" / folder).resolve()
                    file = (root / name).resolve()
                    if file.is_relative_to(root) and file.is_file():
                        mime = {
                            ".js": "text/javascript",
                            ".woff2": "font/woff2",
                            ".svg": "image/svg+xml",
                        }.get(file.suffix, mimetypes.guess_type(name)[0])
                        return self.send(
                            200, file.read_bytes(), mime or "application/octet-stream"
                        )
            self.send(404, {"error": "Not found."})
        except (ValueError, KeyError, TypeError, IndexError, RecursionError):
            self.send(
                400, {"error": "Check the competition, clubs and match settings."}
            )
        except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
            pass
        except (OSError, sqlite3.Error):
            traceback.print_exc()
            self.send(
                500, {"error": "Could not complete the request. Please try again."}
            )

    def log_request(self, code="-", size="-"):
        if int(code) >= 400:
            super().log_request(code, size)
