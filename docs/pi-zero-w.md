# Raspberry Pi Zero W vs Zero 2 W

**Have both?** Put the **Zero 2 W in the car** and keep the Zero W for bench tests or a spare.

| Use | Board | Config |
|-----|--------|--------|
| **Car (recommended)** | **Pi Zero 2 W** | `config/us/union-county-nj.yaml` — 700+800 MHz, optional 16-dir arrow with RF switch |
| **Car (minimal)** or spare | Pi Zero W | `config/us/union-county-nj-pi-zero-w.yaml` — 800 MHz only, no arrow |

Same SD image can boot either board; swap `config/local.yaml` if you move the card between them.

---

## Pi Zero W only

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

## Pi Zero 2 W (full build)

```bash
cp config/us/union-county-nj.yaml config/local.yaml
```

- All four 700/800 MHz bands, faster scans, web HUD with live arrow **after** you add the [4-antenna RF switch](hud-and-bearing.md).
- Until the switch is wired, set `bearing.enabled: false` (same as Zero W).

**Amazon add-ons for Zero 2 W arrow** (optional, ~$35–55): PE42421-class SP4T switch, 4× SMA pigtails, 806–960 MHz antennas — see [amazon-shopping-under-100.md](amazon-shopping-under-100.md) Tier B.