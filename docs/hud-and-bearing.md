# Auto mode + 16-direction HUD

## Auto city / highway (hands-off)

With `auto_mode.enabled: true`, a USB GPS (typically `/dev/ttyUSB1` next to the RTL-SDR on `/dev/ttyUSB0`) sets sensitivity from speed:

| Speed | Mode after **hold_s** (default 8s) |
|-------|-------------------------------------|
| ≥ **50 mph** | `highway` (lower squelch, longer range) |
| ≤ **38 mph** | `city` (higher squelch, fewer tower false alarms) |
| Between | Keeps current mode (hysteresis) |

No buttons while driving. If GPS is missing, the config `active_mode` is used.

## 16-direction arrow

**One omnidirectional antenna cannot show direction.** Free-SBE compares RSSI across **four** antennas (front / right / rear / left) and maps the result to **16 bins** (22.5° steps). **0 = ahead of your car**, 4 = right, 8 = behind, 12 = left.

### Hardware (~$25 on top of base build)

| Part | Role |
|------|------|
| **SP4T RF switch** (e.g. PE42421 breakout) | Selects antenna port from one RTL-SDR |
| **4× λ/4 ~851 MHz** whips or patches | Mount at windshield corners / roof rails |
| **2 GPIO lines** (default BCM **17** + **27**) | Switch address lines |
| Coax from each antenna → switch → dongle | Keep leads short |

Configure in `config/local.yaml` under `bearing` (see `config/us/union-county-nj.yaml`).

### Live HUD

With `ui.enabled: true`, open on a phone or tablet on the Pi Wi‑Fi/hotspot:

**http://&lt;pi-ip&gt;:8765/**

The page uses **Server-Sent Events** (~7 Hz) for a smooth arrow, current auto mode, speed, and SNR. Mount the tablet like a GPS — do not interact while moving.

`var/live_status.json` mirrors the same state for other tools.

## Accuracy expectations

- Works best when a unit is **transmitting** (keyed P25) within ~¼ mile.
- Multipath in cities can wobble the arrow; smoothing is controlled by `bearing.smooth_alpha`.
- Encrypted Union County PD still produces direction from **burst energy**, not voice.