"""Track per-channel activity history to suppress always-on tower channels."""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field


@dataclass
class BusyLearner:
    history_len: int = 32
    min_visits: int = 6
    busy_fraction: float = 0.4
    _history: dict[int, deque[bool]] = field(default_factory=dict)

    def _hist(self, channel_hz: int) -> deque[bool]:
        if channel_hz not in self._history:
            self._history[channel_hz] = deque(maxlen=self.history_len)
        return self._history[channel_hz]

    def record(self, channel_hz: int, active: bool) -> None:
        self._hist(channel_hz).append(active)

    def is_busy(self, channel_hz: int) -> bool:
        h = self._hist(channel_hz)
        if len(h) < self.min_visits:
            return False
        active_count = sum(1 for x in h if x)
        return (active_count / len(h)) >= self.busy_fraction