# US P25 — police-focused setup

Free-SBE targets **patrol-car radios**, not radar guns. In the US that almost always means **APCO P25** on **700/800 MHz** (and sometimes VHF/UHF). This build is **receive-only**: it measures RF energy, does **not** play or decode voice.

## Why “police only” is hard without your local data

On a **trunked** system, fire and EMS share the same towers. A simple wideband scanner cannot tell a police talkgroup from fire without reading the **P25 control channel** (grant messages). Free-SBE v1 therefore:

1. **Defaults to 700/800 MHz mobile/portable transmit bands** — where a **strong nearby burst** is usually public safety, not a grocery store RTU.
2. **Learns and ignores busy tower channels** where you drive daily.
3. Lets you tighten to **your PD uplink frequencies** and (later) **law-enforcement talkgroup IDs**.

That combination is the practical way to get **police-heavy** alerts on a **~$100** RTL-SDR Pi.

## Hardware (recap)

| Part | ~USD |
|------|------|
| RTL-SDR Blog V3/V4 | 35–45 |
| Raspberry Pi Zero 2 W or 3 | 15–35 |
| **~3.5 in** (89 mm) λ/4 on **~851 MHz** — glass mount | 0–15 |
| 12 V → 5 V USB (ignition switched) | 5–15 |

Quarter-wave at 851 MHz: \( \lambda/4 \approx 0.088 \) m.

### Dashboard mount (“facing ahead”)

NJICS mobiles use **vertical polarization**. Keep the dipole **vertical** (one element up, one down), not lying flat on the dash pointing at the windshield.

| Mount style | Reception |
|-------------|-----------|
| Suction cup on **dash**, dipole **vertical** near the windshield (elements up/down) | Good |
| Dipole **horizontal** on the dash, arms aimed **forward/aft** | Poor (cross‑polarization vs patrol radios) |
| Whole puck **flat** on dash but **whip vertical** (single-element stubby) | Good |

“Facing straight ahead” for **one antenna** does not aim the radio pattern like a laser — it is nearly **omnidirectional** around the car when vertical. The **16-direction arrow** (later, with four antennas) is what gives bearing relative to the hood line.

Avoid baking the RTL-SDR in direct sun; tuck the dongle under the dash or in a vent area if you can, with a short SMA extension if needed.

## Install on the Pi

```bash
sudo apt update
sudo apt install -y rtl-sdr python3-pip python3-venv
# Optional: blacklist DVB driver so dongle binds as SDR
sudo python3 -m venv /opt/free-sbe/venv
sudo /opt/free-sbe/venv/bin/pip install -r firmware/requirements.txt
```

Clone or copy this repo to `/opt/free-sbe`.

## Union County, New Jersey (ready-made)

Most Union municipalities use **NJICS** (P25 Phase II), Site **007** Union County Simulcast — [RadioReference system](https://www.radioreference.com/db/sid/7021), [site frequencies](https://www.radioreference.com/db/site/21489).

```bash
# Pi Zero 2 W / Pi 3+:
cp config/us/union-county-nj.yaml config/local.yaml
# Pi Zero W (slower — 800 MHz only, no direction arrow):
cp config/us/union-county-nj-pi-zero-w.yaml config/local.yaml

python3 firmware/sbe_watch.py --dry-run
```

See [pi-zero-w.md](pi-zero-w.md) if you have a **Pi Zero W**.

- **`active_mode: city`** — tuned for dense suburban RF (Elizabeth, Union Twp, etc.).
- **`police_talkgroups`** — county + municipal law IDs (encrypted groups still **burst energy** when keyed).
- **Trunked:** leave `police_uplink_mhz` empty; control channels are learned as always-busy and suppressed.
- **Clark / Summit** PD may not appear as separate NJICS tags; verify on RR if you need them added.

On the Turnpike/GSP, **NJSP** uses other NJICS sites — you may still see 700/800 energy from state units.

## Configure for your county PD

1. Open [RadioReference](https://www.radioreference.com/) → your county → **Trunked System(s)** used by police.
2. Note **mobile / portable output** and especially **input (uplink)** frequencies for law enforcement talkgroups.
3. Copy `config/us/local.example.yaml` → `config/local.yaml`.
4. Fill `police_uplink_mhz` with PD **input** frequencies (MHz). When this list is non-empty, **only** those channels can alert — best police filter without decoding.
5. Add numeric **talkgroup IDs** under `police_talkgroups` for when grant-based watching is enabled (roadmap; IDs help you verify on a scanner app).

Example `config/local.yaml`:

```yaml
police_uplink_mhz:
  - 851.0125
  - 851.0250
police_talkgroups:
  - 1001
active_mode: highway
gain_db: 42
ppm_correction: 2
```

6. Calibrate PPM: use a known strong FM station or `kal`/`rtl_test -p` until sweeps are stable.

## Run

```bash
cd /opt/free-sbe
./firmware/venv/bin/python3 firmware/sbe_watch.py --dry-run   # verify merged config
sudo ./firmware/venv/bin/python3 firmware/sbe_watch.py         # needs USB SDR + GPS for auto mode
```

Open the live arrow HUD: **http://\<pi-ip\>:8765/** (see [hud-and-bearing.md](hud-and-bearing.md)).

Alerts are JSON lines on stdout, e.g.:

```json
{"kind": "police_p25_proximity", "mhz": 851.0125, "snr_db": 24.5, "band": "800_mobile_tx"}
```

Wire a buzzer to **BCM18** for a short beep on alert (optional).

## City vs highway

In `config/local.yaml` set `active_mode: city` or `highway`. Highway lowers SNR threshold (~¼ mi goal on open road); city raises it to reduce tower chatter.

## systemd (optional)

```bash
sudo cp deploy/free-sbe.service /etc/systemd/system/
sudo systemctl enable --now free-sbe
```

## Limits (expect these)

| Situation | Result |
|-----------|--------|
| Radio off or out of vehicle | No alert |
| Encrypted P25 voice | Energy may still be visible; no audio |
| Fire/EMS on same 800 MHz system | May alert unless you use `police_uplink_mhz` narrowing |
| VHF/UHF conventional | Disabled by default (too many business users) |

## Legal

State laws differ on **mobile scanners**, **encryption**, and **use while driving**. You are responsible for compliance. This tool is for **situational awareness** (e.g. yielding to emergency traffic), not evading law enforcement.

## Roadmap

- Optional **P25 control-channel grant watch** (talkgroup → alert) via OP25 hook, using `police_talkgroups`.
- Second RTL-SDR for simultaneous 700 + 800 sweeps (fewer missed bursts).