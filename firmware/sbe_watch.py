#!/usr/bin/env python3
"""
Free-SBE watcher: US P25 police-weighted mobile-band energy detector.

Receive-only: no voice decode. Alerts on strong / rising energy on 700/800 MHz
public-safety transmit segments (and optional narrow police uplink list).
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from collections import deque
from pathlib import Path

import yaml

from busy_learn import BusyLearner
from scanner import ChannelHit, merge_splatter, run_band

ROOT = Path(__file__).resolve().parents[1]


def load_config() -> dict:
    paths = [
        ROOT / "config" / "local.yaml",
        ROOT / "config" / "us" / "police_default.yaml",
    ]
    merged: dict = {}
    for p in paths:
        if p.exists():
            with p.open() as f:
                data = yaml.safe_load(f) or {}
                # local.yaml replaces lists/maps wholesale for these keys
                for key in (
                    "bands",
                    "modes",
                    "busy_learning",
                    "police_talkgroups",
                    "police_uplink_mhz",
                ):
                    if key in data:
                        merged[key] = data[key]
                        data = {k: v for k, v in data.items() if k != key}
                merged.update(data)
    return merged


def mhz_matches_allowlist(hz: int, allow_mhz: list[float], step_khz: float) -> bool:
    if not allow_mhz:
        return True
    tol = int(step_khz * 1000 / 2)
    for m in allow_mhz:
        center = int(m * 1e6)
        if abs(hz - center) <= tol:
            return True
    return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Free-SBE US P25 police-weighted watcher")
    parser.add_argument("--dry-run", action="store_true", help="Print config and exit")
    parser.add_argument("--once", action="store_true", help="Single sweep pass")
    args = parser.parse_args()

    cfg = load_config()
    if args.dry_run:
        print(json.dumps(cfg, indent=2))
        return 0

    mode = cfg.get("modes", {}).get(cfg.get("active_mode", "highway"), {})
    min_snr = float(mode.get("min_snr_db", 24))
    min_weight = float(mode.get("min_police_weight", 0.9))
    repeat_hits = int(mode.get("repeat_hits", 2))
    repeat_window = float(mode.get("repeat_window_s", 12))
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
        all_candidates: list[ChannelHit] = []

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

            step_hz = int(step_khz * 1000)
            for h in hits:
                active = h.snr_db >= 12
                if bl_cfg.get("enabled", True):
                    learner.record(h.hz, active)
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
        now = time.time()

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
                kind = "police_p25_proximity"
                log_alert(kind, hit, {"repeat": repeat_ok, "rise": rise_ok})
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