"""Thread-safe JSON status for the HUD (arrow + mode)."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PATH = ROOT / "var" / "live_status.json"


class LiveState:
    def __init__(self, path: Path | None = None) -> None:
        self.path = path or DEFAULT_PATH
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._data: dict = {
            "ts": 0.0,
            "active": False,
            "mode": "city",
            "auto_mode": False,
            "speed_mph": None,
            "direction": None,
            "direction_deg": None,
            "confidence": 0.0,
            "snr_db": None,
            "mhz": None,
        }

    def update(self, **kwargs) -> dict:
        with self._lock:
            self._data["ts"] = time.time()
            self._data.update(kwargs)
            snapshot = dict(self._data)
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(snapshot))
        tmp.replace(self.path)
        return snapshot

    def read(self) -> dict:
        with self._lock:
            return dict(self._data)