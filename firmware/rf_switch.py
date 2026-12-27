"""Optional 2-bit GPIO RF switch control (one RTL-SDR, four antennas)."""

from __future__ import annotations

import time


class RfAntennaSwitch:
    def __init__(self, gpio_pins: list[int], settle_ms: float = 15.0) -> None:
        self.pins = gpio_pins[:2]
        self.settle_ms = settle_ms
        self._gpio = None
        self._init_gpio()

    def _init_gpio(self) -> None:
        try:
            import RPi.GPIO as GPIO  # type: ignore

            GPIO.setmode(GPIO.BCM)
            for p in self.pins:
                GPIO.setup(p, GPIO.OUT)
            self._gpio = GPIO
        except Exception:
            self._gpio = None

    def select(self, index: int) -> None:
        index &= 0b11
        if not self._gpio or len(self.pins) < 2:
            return
        bits = [(index >> 0) & 1, (index >> 1) & 1]
        self._gpio.output(self.pins[0], bits[0])
        self._gpio.output(self.pins[1], bits[1])
        time.sleep(self.settle_ms / 1000.0)