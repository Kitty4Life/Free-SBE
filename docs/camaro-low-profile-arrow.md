# Camaro / low-visibility arrow install

Goal: **16-direction HUD** with **minimal windshield clutter** and **few long cables**.

## Architecture

One **black box** in the **center console** or **glove box** (Pi, RTL-SDR, GPS, **RF switch**):

```
[Console box]
  RTL-SDR ──short SMA──► SP4T switch ──4× 6–8" pigtails──► antennas
```

No antennas on the **upper windshield**. GPS can sit on the **rear deck** or passenger dash lip (sky view).

## Antenna placement (Camaro-friendly)

NJICS needs **vertical** polarization. Use **short SMA stubs** or small glass pucks—not long scanner whips.

| Logical | Mount | Visibility |
|---------|--------|------------|
| **Front** | **Dash lip** at windshield base (driver or center), whip **vertical**, tops below sight line | Low |
| **Right** | Passenger **A-pillar trim** or rear side glass adhesive puck | Low |
| **Left** | Driver A-pillar / mirror base area (keep legal obstruction rules in mind) | Low |
| **Rear** | **Rear glass** upper corner or package shelf | None forward |

Coupe: rear quarter glass is small—**rear window corner** is the important “behind you” lobe.

**Do not** put four long cables down the headliner if you can avoid it: switch next to the SDR, **only pigtails** reach the glass.

### No adhesive — suction cup / tape only

| Mount | Use for |
|-------|---------|
| **Suction cup** (dipole kit or small PVC cups) | **Rear glass**, **side glass**, **lower windshield corners** (not center windshield) |
| **Painter’s tape or Scotch tape** | **Dash lip** — light **vertical** SMA stub or zip-tied whip (grams, not ounces) |
| **Avoid** | 3M adhesive pucks, VHB, permanent glass mounts |

**Suction tips:** dampen the cup, clean glass, press firm; coupe glass is curved—use **small** cups (1–2 in) on flatter zones (rear window, side glass). Re-check after heat/cold.

**Tape tips:** summer sun softens tape; re-tape monthly. Route pigtails so tape doesn’t peel when doors open.

**Four-way arrow without adhesive:**

1. **Rear** — suction on rear glass (best hold).  
2. **Left / right** — suction on rear **side** glass or lower door glass.  
3. **Front** — **tape** a short vertical stub on **dash lip** under the glass (no suction on horizontal dash).

Cheap extras: multi-pack **small suction cups** + zip ties; or one more [RTL-SDR dipole suction mount](https://www.amazon.com/dp/B075445JDF) part-style cup from the kit spare parts / “small suction cup mount” search.

## Parts (arrow add-on)

| Item | ~$ |
|------|-----|
| SP4T RF switch SMA (PE42421-class) | 15–35 |
| 4× SMA pigtail RG316 **6–8"** (not 10 ft) | 10–15 |
| 4× low-profile 806–960 MHz SMA **stub** or mini glass puck | 20–35 |
| Dupont wires → GPIO **17**, **27** | 5 |
| **Pi Zero 2 W** in car | (have) |

Amazon searches: same as [amazon-shopping-under-100.md](amazon-shopping-under-100.md) Tier B; buy the **shortest** pigtails.

## Software

`config/us/union-county-nj.yaml` → `bearing.enabled: true` (not the Zero-W-only preset).

## If you refuse any extra glass hardware

Keep **one dipole** on a **dash lip** (`bearing.enabled: false`). You get **alerts + speed/mode** on the phone HUD; **no trustworthy arrow**. That is the lowest cable and visibility option.

## Cable count reality

- **Power:** one USB-C → Pi PWR IN (already in your cart).
- **USB:** hub → SDR + GPS (already).
- **RF:** **one** SMA from SDR to switch in console + **four 6–8"** pigtails = **5 short coax total**, no runs to the trunk unless you put the switch there (not recommended).