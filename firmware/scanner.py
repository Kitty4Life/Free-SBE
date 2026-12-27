"""Run rtl_power and turn CSV rows into per-channel SNR."""

from __future__ import annotations

import math
import shutil
import subprocess
from dataclasses import dataclass
from statistics import median


@dataclass(frozen=True)
class ChannelHit:
    hz: int
    snr_db: float
    power_db: float
    band: str
    police_weight: float


def rtl_power_path() -> str:
    for name in ("rtl_power_fftw", "rtl_power"):
        p = shutil.which(name)
        if p:
            return p
    raise FileNotFoundError(
        "Install rtl-sdr (rtl_power or rtl_power_fftw) and ensure it is on PATH."
    )


def run_band(
    *,
    start_mhz: float,
    end_mhz: float,
    step_khz: float,
    device_index: int,
    gain_db: int,
    ppm: int,
    integration_s: float,
    band_name: str,
    police_weight: float,
) -> list[ChannelHit]:
    step_hz = int(step_khz * 1000)
    start_hz = int(start_mhz * 1e6)
    end_hz = int(end_mhz * 1e6)
    bin_path = rtl_power_path()
    cmd = [
        bin_path,
        "-f",
        f"{start_hz}:{end_hz}:{step_hz}",
        "-d",
        str(device_index),
        "-g",
        str(gain_db),
        "-p",
        str(ppm),
        "-i",
        str(integration_s),
        "-1",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False, timeout=120)
    if proc.returncode != 0:
        raise RuntimeError(
            f"rtl_power failed ({proc.returncode}): {proc.stderr.strip() or proc.stdout[:200]}"
        )
    return parse_rtl_power_csv(proc.stdout, band_name, police_weight, step_hz)


def parse_rtl_power_csv(
    text: str, band_name: str, police_weight: float, step_hz: int
) -> list[ChannelHit]:
    hits: list[ChannelHit] = []
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(",")
        if len(parts) < 7:
            continue
        try:
            low_hz = int(float(parts[2]))
            _high_hz = int(float(parts[3]))
            hz_step = int(float(parts[4]))
        except ValueError:
            continue
        if hz_step <= 0:
            hz_step = step_hz
        powers = []
        for p in parts[6:]:
            try:
                v = float(p)
            except ValueError:
                continue
            if math.isfinite(v) and v < 100:
                powers.append(v)
        if not powers:
            continue
        floor = median(powers)
        for i, power_db in enumerate(powers):
            if not math.isfinite(power_db) or power_db >= 100:
                continue
            snr = power_db - floor
            hz = low_hz + i * hz_step
            hits.append(
                ChannelHit(
                    hz=hz,
                    snr_db=snr,
                    power_db=power_db,
                    band=band_name,
                    police_weight=police_weight,
                )
            )
    return hits


def merge_splatter(candidates: list[ChannelHit], step_hz: int) -> list[ChannelHit]:
    """Keep strongest hit within 3× channel spacing (splatter merge)."""
    if not candidates:
        return []
    candidates = sorted(candidates, key=lambda c: c.snr_db, reverse=True)
    kept: list[ChannelHit] = []
    merge_hz = step_hz * 3
    for c in candidates:
        if any(abs(c.hz - k.hz) <= merge_hz for k in kept):
            continue
        kept.append(c)
    return kept