# Amazon cart — arrows + ¼ mi range (Camaro, glovebox hub)

**Layout:** Pi **Zero 2 W** + RTL-SDR + GPS + **SP4T switch** inside **glove box**. One **vent-slot** exit: **4× 8″ pigtails** bundled to a **dash lip “rail”** (tape, 4 vertical stubs). **GPS** on **3 ft USB** to **rear glass suction**. **One** rear stub on **suction** for best behind-you range.

Config: `cp config/us/union-county-nj.yaml config/local.yaml` — `bearing.enabled: true`, **64-bit Lite OS** on Zero **2 W**.

**Polarization:** all stubs **vertical**. Tune/telescope for **~851 MHz** (~3.5″ / 89 mm) on quarter-wave whips.

---

## Checklist — every link

### A) You may already own

| Item | Link |
|------|------|
| RTL-SDR Blog V3 | https://www.amazon.com/dp/B0BMKZCKTF |
| Dipole kit (suction + telescoping legs — use for rear + spares) | https://www.amazon.com/dp/B075445JDF |
| VK-172 GPS | https://www.amazon.com/dp/B00NWEEWW8 |
| GeeekPi hub + case (OTG + power) | https://www.amazon.com/dp/B09Q5CHCGX |
| USB-C → micro-USB (Pi PWR) | https://www.amazon.com/s?k=usb+c+to+micro+usb+3ft |
| LISEN 3× USB-C car charger | search your order |
| 32 GB microSD | https://www.amazon.com/dp/B073JWXGNT |

### B) Required for arrows (buy if missing)

| Item | Link | Notes |
|------|------|--------|
| **Raspberry Pi Zero 2 W** (in-car brain) | https://www.amazon.com/dp/B09LH5SBPS | Skip if already using 2 W in glove box |
| **SP4T RF switch module** (SMA, 0.1–6 GHz class) | https://www.amazon.com/dp/B0DDLKMWFF | Between SDR & antennas; verify GPIO pinout vs `bearing.rf_switch` in config |
| **4× SMA male–male pigtail RG316 ~8 in** | https://www.amazon.com/s?k=SMA+male+to+SMA+male+RG316+8+inch+4 |
| **4× 800 MHz SMA rubber duck** (~3–4 in) | https://www.amazon.com/s?k=800+MHz+SMA+rubber+duck+antenna |
| **Dupont jumper wires** (Pi GPIO → switch) | https://www.amazon.com/s?k=Dupont+jumper+wire+kit |
| **USB 2.0 extension ~3 ft** (GPS → rear glass) | https://www.amazon.com/s?k=USB+2.0+extension+cable+3ft |
| **Small suction cups** (rear GPS + rear antenna) | https://www.amazon.com/s?k=small+suction+cup+mount+1.5+inch |
| **Painter’s tape** (dash lip stubs — no adhesive pucks) | https://www.amazon.com/s?k=3M+blue+painters+tape+0.7 |

### C) Optional (range / fit)

| Item | Link |
|------|------|
| **SMA male–male 6 in** (SDR → switch inside glove box) | https://www.amazon.com/s?k=SMA+male+to+SMA+male+6+inch |
| **Glove box pass-through** — drill/cut vent; no product required |

---

## Outside the glove box (minimal)

| Cable | Where |
|-------|--------|
| **1 bundle** | 4 pigtails (≈8–14″ each) through vent → dash lip rail (tape) |
| **1 USB** | GPS on suction at **rear glass** |
| **0** | No headliner runs; no adhesive pucks |

**Range:** ¼ mi+ needs **rear glass** pickup + vertical 800 MHz stubs; use **highway** auto mode, `gain_db: 40–42`, warm up **busy_learning** on your commute.

---

## GPIO

Default Free-SBE: **BCM 17 + 27** → switch control lines. Match your module’s silkscreen (may label V1/V2 or INT).

If your SP4T board uses different logic, edit `config/local.yaml` → `bearing.rf_switch.gpio_pins`.