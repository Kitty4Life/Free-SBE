# Raspberry Pi Zero W

Your **Pi Zero W** is fine for **detect + GPS auto mode + phone HUD**. It is **too slow** for the full **4-antenna / 16-direction** loop unless you accept very long gaps between updates.

| | Pi Zero W | Pi Zero 2 W |
|--|-----------|-------------|
| CPU | 1× 1 GHz | 4× 1 GHz |
| RAM | 512 MB | 512 MB |
| Free-SBE | 2× 800 MHz bands, 1 antenna | 4 bands, 4 antennas + arrow |
| Typical full sweep | ~15–40 s | ~8–20 s (4 ant much longer) |

## Recommended config

```bash
cp config/us/union-county-nj-pi-zero-w.yaml config/local.yaml
```

Or Union full preset + overlay:

```bash
cp config/us/union-county-nj.yaml config/local.yaml
# Then add keys from config/us/pi-zero-w-tuning.yaml (bands, bearing off, dwell).
```

- **`bearing.enabled: false`** until you upgrade the board or accept slow scans.
- **800 MHz bands only** on Zero W (still covers NJICS patrol mobile TX in Union County).
- Use **Raspberry Pi OS Lite (32-bit)** on a **32 GB** card.

## USB (important)

Zero W has **one** micro-USB data port. You need a **powered OTG hub**:

1. Pi **power** input (separate port on Zero W — use “PWR IN”)
2. Hub on **USB** port → RTL-SDR + GPS dongle

Under-powered setups reboot or drop the SDR.

## What to buy (you already have the Pi)

| Item | ~$ |
|------|-----|
| RTL-SDR Blog V3 or dipole kit | 38–48 |
| Powered micro-USB OTG hub | 10–14 |
| USB GPS VK-172 / VK-162 | 13–17 |
| 32 GB microSD (if needed) | 7 |
| Car USB 5 V 2.4 A+ | 8–12 |
| SMA dipole on glass (~3.5″ legs @ 851 MHz) | incl. in kit |

**~$75–90** without a new Pi.

## Arrow HUD on Zero W

The web UI at **:8765** still runs. With bearing off, the arrow stays dim; you still get **mode**, **speed**, and **SNR** when a burst is seen.

To enable direction later: **Pi Zero 2 W** (or Pi 3) + RF switch kit — see [hud-and-bearing.md](hud-and-bearing.md).