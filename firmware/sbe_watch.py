#!/usr/bin/env python3
"""
Free-SBE watcher: US P25 police-weighted mobile-band energy detector.

Receive-only: no voice decode. GPS auto city/highway mode; optional 4-antenna
bearing (16 directions) + live HUD.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from collections import deque
from pathlib import Path

import yaml

from bearing import AntennaPort, bearing_from_rssi, smooth_direction
from busy_learn import BusyLearner
from gps_auto_mode import AutoModeConfig, GpsSpeedReader, ModeController
from live_state import LiveState
from rf_switch import RfAntennaSwitch
from scanner import ChannelHit, merge_splatter, run_band

ROOT = Path(__file__).resolve().parents[1]


def load_config() -> dict:
    paths = [
        ROOT / "config" / "local.yaml",
        ROOT / "config" / "us" / "police_default.yaml",
    ]
    merged: dict = {}
    replace_keys = (
        "bands",
        "modes",
        "busy_learning",
        "police_talkgroups",
        "police_uplink_mhz",
        "auto_mode",
        "bearing",
        "ui",
    )
    for p in paths:
        if p.exists():
            with p.open() as f:
                data = yaml.safe_load(f) or {}
                for key in replace_keys:
                    if key in data:
                        merged[key] = data[key]
                        data = {k: v for k, v in data.items() if k != key}
                merged.update(data)
    return merged


def parse_antennas(cfg: dict) -> list[tuple[AntennaPort, int]]:
    bcfg = cfg.get("bearing") or {}
    raw = bcfg.get("antennas") or [{"id": "main", "azimuth_deg": 0, "switch_index": 0}]
    out: list[tuple[AntennaPort, int]] = []
    for a in raw:
        out.append(
            (
                AntennaPort(str(a["id"]), float(a.get("azimuth_deg", 0))),
                int(a.get("switch_index", 0)),
            )
        )
    return out


def mhz_matches_allowlist(hz: int, allow_mhz: list[float], step_khz: float) -> bool:
    if not allow_mhz:
        return True
    tol = int(step_khz * 1000 / 2)
    for m in allow_mhz:
        center = int(m * 1e6)
        if abs(hz - center) <= tol:
            return True
    return False


def mode_params(cfg: dict, mode_name: str) -> dict:
    return cfg.get("modes", {}).get(mode_name, cfg.get("modes", {}).get("highway", {}))


def main() -> int:
    parser = argparse.ArgumentParser(description="Free-SBE US P25 police-weighted watcher")
    parser.add_argument("--dry-run", action="store_true", help="Print config and exit")
    parser.add_argument("--once", action="store_true", help="Single sweep pass")
    args = parser.parse_args()

    cfg = load_config()
    if args.dry_run:
        print(json.dumps(cfg, indent=2))
        return 0

    ui_cfg = cfg.get("ui") or {}
    if ui_cfg.get("enabled", True):
        from ui_server import start_ui_server

        start_ui_server(str(ui_cfg.get("host", "0.0.0.0")), int(ui_cfg.get("port", 8765)))

    live = LiveState()
    bcfg_full = cfg.get("bearing") or {}
    bearing_on = bool(bcfg_full.get("enabled", False))
    directions = int(bcfg_full.get("directions", 16))
    smooth_alpha = float(bcfg_full.get("smooth_alpha", 0.35))
    antennas = parse_antennas(cfg) if bearing_on else [
        (AntennaPort("main", 0.0), 0)
    ]

    sw_cfg = (bcfg_full.get("rf_switch") or {}) if bearing_on else {}
    switch = None
    if bearing_on and sw_cfg.get("gpio_pins"):
        switch = RfAntennaSwitch(sw_cfg["gpio_pins"], float(sw_cfg.get("settle_ms", 15)))

    auto_cfg = cfg.get("auto_mode") or {}
    auto_on = bool(auto_cfg.get("enabled", False))
    gps = GpsSpeedReader(auto_cfg.get("gps_serial") if auto_on else None, int(auto_cfg.get("baud", 9600)))
    mode_ctl = ModeController(
        AutoModeConfig(
            speed_highway_mph=float(auto_cfg.get("speed_highway_mph", 50)),
            speed_city_mph=float(auto_cfg.get("speed_city_mph", 38)),
            hold_s=float(auto_cfg.get("hold_s", 8)),
        ),
        fallback=str(cfg.get("active_mode", "highway")),
    )
    if not auto_on:
        mode_ctl.current = str(cfg.get("active_mode", "highway"))

    allow_mhz = cfg.get("police_uplink_mhz") or []
    bl_cfg = cfg.get("busy_learning", {})
    learner = BusyLearner(
        history_len=int(bl_cfg.get("history_per_channel", 32)),
        min_visits=int(bl_cfg.get("min_visits_before_busy", 6)),
        busy_fraction=float(bl_cfg.get("busy_fraction", 0.4)),
    )
    warmup = int(bl_cfg.get("warmup_sweeps", 6))
    cooldown = float(cfg.get("alert_cooldown_s", 120))

    rise_cfg = cfg.get("rise_detect", {})
    rise_on = bool(rise_cfg.get("enabled", True))
    min_rise = float(rise_cfg.get("min_rise_db", 8))
    rise_window = float(rise_cfg.get("window_s", 3))

    power_history: dict[int, deque[tuple[float, float]]] = {}
    hit_times: dict[int, deque[float]] = {}
    last_alert: dict[int, float] = {}
    sweep_idx = 0
    direction_bin: int | None = None

    def log_alert(kind: str, hit: ChannelHit, extra: dict | None = None):
        mhz = hit.hz / 1e6
        payload = {
            "ts": time.time(),
            "kind": kind,
            "mhz": round(mhz, 4),
            "snr_db": round(hit.snr_db, 1),
            "band": hit.band,
            "police_weight": hit.police_weight,
        }
        if extra:
            payload.update(extra)
        print(json.dumps(payload), flush=True)
        try:
            gpio_beep()
        except Exception:
            pass

    while True:
        sweep_idx += 1
        now = time.time()
        speed = gps.poll() if auto_on else None
        if auto_on:
            mode_ctl.update_speed(speed, now)
        mode_name = mode_ctl.current
        mode = mode_params(cfg, mode_name)
        min_snr = float(mode.get("min_snr_db", 24))
        min_weight = float(mode.get("min_police_weight", 0.9))
        repeat_hits = int(mode.get("repeat_hits", 2))
        repeat_window = float(mode.get("repeat_window_s", 12))

        # antenna_id -> list of hits this sweep
        per_antenna_hits: dict[str, list[ChannelHit]] = {a.id: [] for a, _ in antennas}
        all_candidates: list[ChannelHit] = []

        for ant, switch_idx in antennas:
            if switch:
                switch.select(switch_idx)
            for band in cfg.get("bands", []):
                step_khz = float(band["step_khz"])
                try:
                    hits = run_band(
                        start_mhz=float(band["start_mhz"]),
                        end_mhz=float(band["end_mhz"]),
                        step_khz=step_khz,
                        device_index=int(cfg.get("device_index", 0)),
                        gain_db=int(cfg.get("gain_db", 40)),
                        ppm=int(cfg.get("ppm_correction", 0)),
                        integration_s=float(cfg.get("integration_seconds", 1.0)),
                        band_name=str(band["name"]),
                        police_weight=float(band.get("police_weight", 1.0)),
                    )
                except FileNotFoundError as e:
                    print(f"ERROR: {e}", file=sys.stderr)
                    return 1
                except RuntimeError as e:
                    print(f"WARN: band {band.get('name')}: {e}", file=sys.stderr)
                    continue

                for h in hits:
                    active = h.snr_db >= 12
                    if bl_cfg.get("enabled", True):
                        learner.record(h.hz, active)

                per_antenna_hits[ant.id].extend(hits)

                for h in hits:
                    if h.police_weight < min_weight:
                        continue
                    if not mhz_matches_allowlist(h.hz, allow_mhz, step_khz):
                        continue
                    if bl_cfg.get("enabled", True) and learner.is_busy(h.hz):
                        continue
                    if sweep_idx <= warmup:
                        continue
                    if h.snr_db >= min_snr:
                        all_candidates.append(h)

        step_hz = 12500
        merged = merge_splatter(all_candidates, step_hz)

        best_hit: ChannelHit | None = merged[0] if merged else None
        if not best_hit and all_candidates:
            best_hit = max(all_candidates, key=lambda h: h.snr_db)

        bearing_samples: list[tuple[AntennaPort, float]] = []
        confidence = 0.0
        if best_hit and bearing_on and len(antennas) > 1:
            for ant, _ in antennas:
                if not per_antenna_hits[ant.id]:
                    continue
                nearest = min(
                    per_antenna_hits[ant.id],
                    key=lambda h: abs(h.hz - best_hit.hz),
                )
                if abs(nearest.hz - best_hit.hz) <= step_hz * 2:
                    bearing_samples.append((ant, nearest.power_db))

        if bearing_samples:
            raw_bin, _angle_deg, confidence = bearing_from_rssi(
                bearing_samples, directions=directions
            )
            direction_bin = smooth_direction(
                direction_bin, raw_bin, directions=directions, alpha=smooth_alpha
            )
        elif not bearing_on:
            direction_bin = None

        active_display = bool(best_hit and best_hit.snr_db >= min_snr * 0.85)
        live.update(
            active=active_display,
            mode=mode_name,
            auto_mode=auto_on,
            speed_mph=round(speed, 1) if speed is not None else None,
            direction=direction_bin,
            direction_deg=round(direction_bin * (360 / directions), 1) if direction_bin is not None else None,
            confidence=round(confidence, 2),
            snr_db=round(best_hit.snr_db, 1) if best_hit else None,
            mhz=round(best_hit.hz / 1e6, 4) if best_hit else None,
        )

        for hit in merged:
            if now - last_alert.get(hit.hz, 0) < cooldown:
                continue

            hist = power_history.setdefault(hit.hz, deque(maxlen=20))
            hist.append((now, hit.power_db))
            ht = hit_times.setdefault(hit.hz, deque(maxlen=10))
            ht.append(now)
            while ht and now - ht[0] > repeat_window:
                ht.popleft()

            rise_ok = False
            if rise_on and len(hist) >= 2:
                old_t, old_p = hist[0]
                if now - old_t <= rise_window and (hit.power_db - old_p) >= min_rise:
                    rise_ok = True

            repeat_ok = len(ht) >= repeat_hits
            if repeat_ok or rise_ok:
                extra = {
                    "repeat": repeat_ok,
                    "rise": rise_ok,
                    "mode": mode_name,
                    "direction": direction_bin,
                }
                log_alert("police_p25_proximity", hit, extra)
                last_alert[hit.hz] = now

        if args.once:
            break
        time.sleep(float(cfg.get("dwell_seconds", 0.25)))

    return 0


def gpio_beep():
    """Optional: wire active buzzer to BCM18. No-op if GPIO unavailable."""
    try:
        import RPi.GPIO as GPIO  # type: ignore

        if not getattr(gpio_beep, "_init", False):
            GPIO.setmode(GPIO.BCM)
            GPIO.setup(18, GPIO.OUT)
            gpio_beep._init = True  # type: ignore
        GPIO.output(18, GPIO.HIGH)
        time.sleep(0.08)
        GPIO.output(18, GPIO.LOW)
    except ImportError:
        pass


if __name__ == "__main__":
    sys.exit(main())