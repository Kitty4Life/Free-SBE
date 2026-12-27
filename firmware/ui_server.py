#!/usr/bin/env python3
"""Minimal live HUD: 16-direction arrow + mode (SSE)."""

from __future__ import annotations

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from live_state import DEFAULT_PATH, LiveState

ROOT = Path(__file__).resolve().parents[1]
STATIC = Path(__file__).resolve().parent / "static"


class Handler(BaseHTTPRequestHandler):
    state: LiveState = LiveState()

    def log_message(self, fmt, *args):
        return

    def do_GET(self):
        path = urlparse(self.path).path
        if path in ("/", "/index.html"):
            body = (STATIC / "index.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/api/status":
            raw = DEFAULT_PATH.read_text() if DEFAULT_PATH.exists() else "{}"
            body = raw.encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/events":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            last = ""
            for _ in range(600):
                try:
                    chunk = DEFAULT_PATH.read_text() if DEFAULT_PATH.exists() else "{}"
                except OSError:
                    chunk = "{}"
                if chunk != last:
                    self.wfile.write(f"data: {chunk}\n\n".encode())
                    self.wfile.flush()
                    last = chunk
                time.sleep(0.15)
            return
        self.send_error(404)


def start_ui_server(host: str = "0.0.0.0", port: int = 8765) -> ThreadingHTTPServer:
    httpd = ThreadingHTTPServer((host, port), Handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd