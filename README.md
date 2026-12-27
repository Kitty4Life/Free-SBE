# Free-SBE

Open, receive-only **US P25 police-weighted** proximity detector (~**¼ mile** / **$100**), inspired by Blu Eye / “Blind Spot”–style gadgets.

- **Not** a radar detector.
- **Does not** decode voice—only RF energy on public-safety transmit bands (700/800 MHz by default).
- **Police focus:** narrow with `police_uplink_mhz` in `config/local.yaml` (from RadioReference).

## Quick start (US police)

```bash
pip install -r firmware/requirements.txt
cp config/us/local.example.yaml config/local.yaml   # edit uplink freqs
python3 firmware/sbe_watch.py --dry-run
python3 firmware/sbe_watch.py                         # RTL-SDR on USB
```

Full wiring, county setup, and legal notes: **[docs/us-police-setup.md](docs/us-police-setup.md)**.

**Hands-off driving:** GPS auto **city/highway** mode + live **16-direction** arrow HUD → **[docs/hud-and-bearing.md](docs/hud-and-bearing.md)** (`http://<pi>:8765/`).

**Amazon parts (~$100):** **[docs/amazon-shopping-under-100.md](docs/amazon-shopping-under-100.md)**.

## What the Instagram reel is showing

Account **driveblindspot** promotes **Blind Spot**: an in-car device (beeps, LEDs, small display) that warns when it believes a **police / emergency vehicle radio** is nearby—even without lights and sirens. It is **pre-production** (waitlist-style marketing; comments ask about range and orders).

Mechanically, that category matches **Target Blu Eye** and similar products:

| Commercial approach | What it listens for | Typical range |
|---------------------|---------------------|---------------|
| **Blu Eye (UK/EU)** | TETRA / Airwave **uplink** keep-alive bursts (~every few seconds), 380–430 MHz | Hundreds of m → ~1 km with external antenna |
| **US “BluPi”-style DIY** | P25 activity on **vehicle repeaters** (~700–860 MHz band, jurisdiction-specific) | Highly variable; ¼ mile is a reasonable **target** with a good antenna |
| **Reel / early Blind Spot** (per RDForum teardown guesses) | ESP32 + **CC1101** sub-GHz ISM scanner | **Unlikely** to hit ¼ mile on public-safety bands—the CC1101 does not cover US 7/800 MHz P25 or UK TETRA the way a wideband SDR or dedicated 380 MHz front-end does |

The reel’s *idea* is sound: emergency mobiles **ping the network often**, power follows **inverse square law**, so a **passive strength + pattern** detector can estimate “something active is getting closer.” The *hardware* in cheap ESP32/CC1101 marketing often **cannot** reach ¼ mile on the frequencies that matter in your country.

## Pick your country first

| Region | Network | Build path in this doc |
|--------|---------|-------------------------|
| **UK / most of EU** | TETRA (Airwave, etc.), **380–430 MHz** | [Path A – TETRA](#path-a-tetra--100-rtl-sdr) or [Path B – analog front-end](#path-b-analog-rf-front-end-tetra-blu-eye-class) |
| **United States** | **P25** (not TETRA nationwide) | [Path C – US P25](#path-c-united-states-p25-on-rtl-sdr) |

**Legal:** Laws differ (vehicle scanner rules, “intercept” statutes, ham vs Part 15 devices). You are responsible for compliance where you drive. These designs are **receive-only** and avoid demodulating message content; that does not make them legal everywhere.

## Shared physics for ¼ mile on $100

1. **Antenna beats silicon.** A **¼-wave monopole or V-dipole** on the windshield/roof, clear of heated glass metal, matters more than an extra $30 in MCU.
   - **392 MHz** (mid TETRA): λ/4 ≈ **19 cm** (~7.5 in) radiating element.
   - **850 MHz** (US example): λ/4 ≈ **8.8 cm** (~3.5 in).
2. **Detect bursts, not “is there RF.”** City Wi‑Fi, dash cams, and tire-pressure ISM junk create false positives unless you require **repeating TETRA-like / P25-like** timing (commercial units use waveform checks; DIY often uses **squelch + repetition** first, then tighten).
3. **Highway vs city squelch.** Higher threshold in town; lower on open road—same as Blu Eye “City” vs “Highway.”
4. **Missed detections happen** when radios are off, in **DMO/direct mode**, or not transmitting while you sweep another MHz slice (RTL-SDR limitation).

---

## Path A: TETRA (~$100, RTL-SDR)

Proven hobby pattern (Pi + dongle + `rtl_power`), used in multiple EU forum builds and projects like [bluebark-lite](https://github.com/IDEall/bluebark-lite).

### Bill of materials (approximate USD)

| Item | Cost | Notes |
|------|------|--------|
| RTL-SDR Blog V3/V4 | $35–45 | Stable oscillator helps burst detection |
| Raspberry Pi Zero 2 W (or used Pi 3) | $15–35 | Zero 2 W is enough for scan + UI |
| MicroSD, USB power, wires | $10 | |
| 380–400 MHz antenna (V-dipole DIY or SMA whip) | $0–15 | ~17 cm per leg for V-dipole; mount vertical polarization |
| 0.96" OLED + piezo + 3 buttons | $8–12 | Optional; phone Wi‑Fi UI works for bench only |
| 12 V → 5 V USB adapter (ignition-switched) | $5–15 | For install |

**Total:** ~$75–120 depending on Pi choice.

### Signal chain

```
Antenna → RTL-SDR → rtl_power_fftw (sweep 380–385 MHz in overlapping chunks)
       → peak hold / debounce → squelch + repeat filter → OLED + beep
```

### Software starting points

- [bluebark-lite](https://github.com/IDEall/bluebark-lite) — OLED, squelch, buzzer, no decoding.
- [Morgan Stern – TETRA scanner notes](https://morganstern.tech/notes/tetra-scanner.html) — burst-shape checks with RF Drive + RTL-SDR (good reference for tightening false alarms).

### Range expectation

Open road with external antenna: **400 m+** when the emergency unit is on-network and transmitting keep-alives is realistic. Urban canyons and low squelch in “city mode” will be shorter—tune empirically.

---

## Path B: Analog RF front-end (TETRA, Blu Eye class)

Reverse-engineered architecture (see [Katie’s write-up](https://katie.games/projects/RadioDetectors/)): **SAW bandpass (380–400 MHz) → LNA → log detector (e.g. AD8313) → MCU ADC → UI**. No decoding; voltage ∝ RF power in the band.

| Item | Cost |
|------|------|
| Custom or prototype PCB (SAW + AD8313 + LNAs) | $30–50 for small batch |
| STM32 “Blue Pill” or ESP32-S3 **without** using Wi‑Fi/BT during detect | $5–10 |
| OLED 128×32 | $5 |
| Buck from 12 V | $3 |
| External UHF whip | $15–25 |

**Pros:** Lower CPU, faster response, less USB noise than dongle. **Cons:** PCB skills; tuning filters.

---

## Path C: United States (P25 on RTL-SDR)

TETRA-focused reels and Blu Eye **do not map 1:1** to the US. Vehicle **P25** activity is commonly hunted in **UHF public-safety segments** (exact MHz varies by county). The old **BluPi** thread (~$100 BOM) used a Pi + RTL-SDR + optional second dongle for **~150 MHz and ~855–860 MHz** sweeps.

### Bill of materials

Same as Path A, but antennas and scan plans must match **your** band plan (RR Tech / RadioReference for your county). Example 800 MHz whip or **cut 850 MHz λ/4** for a test antenna.

### Software

- Start from power-spectrum scanning (as BluPi described); add **GPS logging** only if you need speed-adaptive squelch.
- Expect **more iteration** than TETRA—simulcast, trunking, and control channels can confuse a simple power detector until filters improve.

### Range

¼ mile when the mobile is transmitting and the antenna has line-of-sight is a fair **design target**, not a guarantee.

---

## What not to build for ¼ mile on $100

- **ESP32 + CC1101 “blind spot clone”** scanning only 315/433/868/915 MHz ISM: wrong band for US P25; marginal for TETRA (390 MHz is at the edge of cheap modules). Forum builders with **multiple amplified antennas** still report uncertain range.
- **Phone BLE/Wi‑Fi scanner apps**: short range, unrelated to squad car radio networks.

---

## Repository layout

```
firmware/sbe_watch.py   # Main watcher (rtl_power → JSON alerts)
firmware/scanner.py     # rtl_power CSV → SNR
config/us/              # US P25 police defaults + local.example.yaml
config/local.yaml       # Your county uplinks (gitignored)
docs/us-police-setup.md
deploy/free-sbe.service
```

---

## References

- Target Blu Eye GO manual — 380–430 MHz, periodic registration ~4 s, receive-only waveform recognition.
- [Making radio detectors](https://katie.games/projects/RadioDetectors/) — analog TETRA detector reverse engineering.
- [bluebark-lite](https://github.com/IDEall/bluebark-lite) — RTL-SDR TETRA **strength** monitor.
- [BluPi thread (US, ~$100)](https://www.rdforum.org/threads/51429/) — Pi + RTL-SDR concept.
- [RDForum: Blind Spot / driveblindspot](https://www.rdforum.org/threads/155869/) — hardware skepticism and alternatives.

---

## Safety

Use alerts to **yield to emergency vehicles**, not to evade law enforcement. Mount displays where they do not block the road view. Do not operate a distracting UI while driving.