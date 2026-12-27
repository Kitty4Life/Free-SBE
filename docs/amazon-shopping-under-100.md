# Amazon shopping list (~$100)

Prices on Amazon move constantly (Pi boards are often marked up). Use this as a **cart checklist**, not a guarantee. Search the **ASIN** on Amazon for the current price.

## What you are building

| Tier | What you get | Typical total |
|------|----------------|---------------|
| **A — Core (~$100)** | P25 detect, GPS auto city/highway, HUD on **your phone** | ~$90–$115 |
| **B — Direction (+$35–55)** | 16-way arrow (needs 4 antennas + RF switch) | ~$130–$170 all-in |

Tier A uses **one antenna** — set `bearing.enabled: false` in config until Tier B is installed.

---

## Already have a **Pi Zero W**?

Skip the Pi row. Use [union-county-nj-pi-zero-w.yaml](../config/us/union-county-nj-pi-zero-w.yaml) — **~$75–90** for SDR + hub + GPS + SD + charger. Details: [pi-zero-w.md](pi-zero-w.md).

---

## Tier A — Core cart (target ≤ ~$100)

| # | Item | Why | ~$ | Amazon (ASIN) |
|---|------|-----|-----|----------------|
| 1 | **RTL-SDR Blog V3** (dongle only, SMA) | 700/800 MHz P25 sweeps; 1 PPM TCXO | 38 | [B0BMKZCKTF](https://www.amazon.com/dp/B0BMKZCKTF) |
| 2 | **Raspberry Pi Zero 2 W** *(skip if you have Pi Zero W)* | Runs `sbe_watch` + web HUD | 15–68 | [B09LH5SBPS](https://www.amazon.com/dp/B09LH5SBPS) — **often ~$68 on Amazon; ~$15 at Micro Center if you can visit one** |
| 3 | **Micro SD 32 GB** (SanDisk Ultra / Samsung) | OS + software | 7 | Search “32GB micro SD A2” |
| 4 | **Micro USB OTG hub** (powered preferred) | Zero has one USB port — need **SDR + GPS** together | 9–14 | Search “Raspberry Pi Zero OTG powered hub” (e.g. GeeekPi / UGREEN) |
| 5 | **USB GPS** (VK-172 or VK-162, 9600 baud) | Auto mode by speed | 13–17 | [B078Y52FGQ](https://www.amazon.com/dp/B078Y52FGQ) (VK-162) or search “VK-172 USB GPS” |
| 6 | **Dipole / mount antenna** | Use RTL-SDR Blog **dipole kit** OR cut elements to **~3.5 in (89 mm)** each for **851 MHz**, mount on glass | 0–10 | Included if you buy kit [B011HVUEME](https://www.amazon.com/dp/B011HVUEME) (~$48, **replaces row 1+6**) |
| 7 | **12 V USB charger** (2.4 A+ per port) | Pi + dongle load; ignition USB is fine for bench | 8–12 | Search “dual USB car charger 24W” |
| 8 | **SMA extension** 1–3 ft (optional) | Antenna on windshield, dongle inside | 7–10 | Search “SMA male to SMA male RG316” |

### Budget math (examples)

**Cheapest sane path (~$95)** if Pi is **not** from Amazon:

- RTL-SDR dongle only $38 + Micro Center Pi Zero 2 W $15 + SD $7 + OTG hub $12 + GPS $14 + car USB $10 ≈ **$96**

**All-Amazon path** when Pi is ~$68:

- Dongle $38 + Pi $68 already blows $100 → buy Pi elsewhere **or** use a **Pi 3/4 you already own** and skip row 2.

**Kit shortcut:** [B011HVUEME](https://www.amazon.com/dp/B011HVUEME) V3 + dipole **$48** + Pi + SD + hub + GPS + charger ≈ **$100–$130** depending on Pi source.

### Trim antenna for NJ 800 MHz (Union County / NJICS)

From the dipole kit: each leg ≈ **88 mm (3.46 in)** for center ~851 MHz. Mount **vertically** on glass (passenger side is fine). See [us-police-setup.md](us-police-setup.md).

### Config for Tier A (no direction yet)

In `config/local.yaml`:

```yaml
bearing:
  enabled: false
```

HUD and GPS auto mode still work; arrow stays idle.

---

## Tier B — 16-direction arrow (add later)

Requires **four** antenna feeds and a **switch** into **one** RTL-SDR. Not realistic to squeeze into $100 with Tier A.

| # | Item | Why | ~$ | Amazon search / notes |
|---|------|-----|-----|------------------------|
| 9 | **SP4T RF switch breakout** (PE42421 / SKY13414 class) | GPIO selects front/right/rear/left | 15–35 | Search “PE42421 RF switch module SMA” or “SP4T RF switch 700 MHz” |
| 10 | **4× SMA pigtails** RG316, 6–12 in | Antenna to switch | 10–15 | Search “SMA male pigtail RG316 8 inch 4 pack” |
| 11 | **3–4× glass-mount SMA antennas** 806–960 MHz **or** 4 dipole elements | Spatial separation matters | 20–40 | Search “800 MHz SMA antenna” — avoid tiny 433 MHz-only whips |
| 12 | **Jumper wires** (DuPont) | GPIO 17, 27 to switch + GND | 5 | Search “Dupont jumper kit” |

Wire GPIO per [hud-and-bearing.md](hud-and-bearing.md) (`bearing.rf_switch.gpio_pins: [17, 27]`).

---

## Do **not** need on Amazon

- Tablet for HUD — use your **phone** on `http://<pi-ip>:8765/` over Pi Wi‑Fi or CarPlay hotspot.
- “Police scanner” app hardware — unrelated.
- **CC1101 / ESP32 Blind Spot clone** — wrong band for NJICS P25.
- Radar detector.

---

## USB port order on the Pi

| Device | Typical node |
|--------|----------------|
| RTL-SDR | `/dev/ttyUSB0` (first plugged) |
| GPS | `/dev/ttyUSB1` |

If swapped, set `auto_mode.gps_serial` in `config/local.yaml`.

---

## One-line checklist

```
[ ] RTL-SDR Blog V3 (B0BMKZCKTF or dipole kit B011HVUEME)
[ ] Pi Zero 2 W (+ 32GB SD + OTG powered hub)
[ ] USB GPS VK-162/172
[ ] Car USB 5V 2.4A+
[ ] 851 MHz dipole on glass (~3.5" legs)
[ ] (Later) SP4T switch + 4 antennas for arrow
```