"""GPS speed-based city/highway mode switching (no driver input)."""

from __future__ import annotations

import time
from dataclasses import dataclass


@dataclass
class AutoModeConfig:
    speed_highway_mph: float = 50.0
    speed_city_mph: float = 38.0
    hold_s: float = 8.0


class GpsSpeedReader:
    """Read NMEA RMC/VTG from a serial GPS. Works without GPS (speed unknown)."""

    def __init__(self, device: str | None, baud: int = 9600) -> None:
        self._device = device
        self._baud = baud
        self._speed_mph: float | None = None
        self._last_fix: float = 0.0
        self._ser = None
        if device:
            self._open()

    def _open(self) -> None:
        try:
            import serial  # type: ignore

            self._ser = serial.Serial(self._device, self._baud, timeout=0.2)
        except Exception:
            self._ser = None

    def poll(self) -> float | None:
        if not self._ser:
            return self._speed_mph
        try:
            line = self._ser.readline().decode("ascii", errors="ignore").strip()
        except Exception:
            return self._speed_mph
        if not line.startswith("$"):
            return self._speed_mph
        mph = _parse_nmea_speed_mph(line)
        if mph is not None:
            self._speed_mph = mph
            self._last_fix = time.time()
        return self._speed_mph


def _parse_nmea_speed_mph(line: str) -> float | None:
    # $GPRMC / $GNRMC — field 7 = speed knots
    if line[3:6] == "RMC" and line.count(",") >= 7:
        parts = line.split(",")
        if parts[2] != "A":  # invalid fix
            return None
        try:
            knots = float(parts[7])
        except ValueError:
            return None
        return knots * 1.15078
    # $GPVTG — field 7 often km/h, field 5 may be knots
    if line[3:6] == "VTG":
        parts = line.split(",")
        if len(parts) >= 8 and parts[7] == "N" and parts[5]:
            try:
                return float(parts[5]) * 1.15078
            except ValueError:
                pass
        if len(parts) >= 10 and parts[9] == "K" and parts[7]:
            try:
                return float(parts[7]) * 0.621371
            except ValueError:
                pass
    return None


class ModeController:
    def __init__(self, cfg: AutoModeConfig, fallback: str = "city") -> None:
        self.cfg = cfg
        self.fallback = fallback
        self.current = fallback
        self._pending: str | None = None
        self._pending_since = 0.0

    def update_speed(self, speed_mph: float | None, now: float | None = None) -> str:
        now = now or time.time()
        if speed_mph is None:
            return self.current
        target = self.current
        if speed_mph >= self.cfg.speed_highway_mph:
            target = "highway"
        elif speed_mph <= self.cfg.speed_city_mph:
            target = "city"
        if target == self.current:
            self._pending = None
            return self.current
        if self._pending != target:
            self._pending = target
            self._pending_since = now
            return self.current
        if now - self._pending_since >= self.cfg.hold_s:
            self.current = target
            self._pending = None
        return self.current