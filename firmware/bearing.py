"""Estimate bearing to RF source from 4 (or more) directional antenna RSSIs."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class AntennaPort:
    id: str
    azimuth_deg: float  # 0 = front of vehicle, 90 = passenger side


def bearing_from_rssi(
    samples: list[tuple[AntennaPort, float]],
    *,
    directions: int = 16,
    min_db: float = -80.0,
) -> tuple[int, float, float]:
    """
    Return (direction_bin 0..directions-1, angle_deg, confidence 0..1).
    angle_deg: 0 front, 90 right, 180 rear, 270 left.
    """
    if not samples or directions < 1:
        return 0, 0.0, 0.0

    x = 0.0
    y = 0.0
    weights: list[float] = []
    for ant, power_db in samples:
        w = 10 ** ((power_db - min_db) / 10.0)
        if w < 0.01:
            continue
        rad = math.radians(ant.azimuth_deg)
        x += w * math.sin(rad)
        y += w * math.cos(rad)
        weights.append(w)
    if not weights:
        return 0, 0.0, 0.0

    angle = math.degrees(math.atan2(x, y)) % 360.0
    mag = math.hypot(x, y)
    confidence = min(1.0, mag / sum(weights))
    step = 360.0 / directions
    direction_bin = int(round(angle / step)) % directions
    return direction_bin, angle, confidence


def smooth_direction(
    prev_bin: int | None,
    new_bin: int,
    *,
    directions: int = 16,
    alpha: float = 0.35,
) -> int:
    """Circular EMA in bin space for stable arrow on HUD."""
    if prev_bin is None:
        return new_bin
    # unwrap shortest arc
    diff = ((new_bin - prev_bin + directions // 2) % directions) - directions // 2
    blended = prev_bin + alpha * diff
    return int(round(blended)) % directions