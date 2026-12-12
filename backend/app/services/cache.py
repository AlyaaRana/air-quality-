from __future__ import annotations

import threading
import time
from typing import Any, Protocol


class Cache(Protocol):
    """Minimal cache interface, shaped so Redis can replace it unchanged."""

    def get(self, key: str) -> Any | None: ...

    def set(self, key: str, value: Any) -> None: ...


class InMemoryTTLCache:
    """Thread-safe store with per-entry expiry.

    Milestone 1 keeps everything in-process; the ``Cache`` protocol is the seam
    where a Redis-backed implementation will plug in.
    """

    def __init__(self, ttl_seconds: float) -> None:
        self._ttl = max(1.0, float(ttl_seconds))
        self._items: dict[str, tuple[float, Any]] = {}
        self._lock = threading.Lock()

    def get(self, key: str) -> Any | None:
        with self._lock:
            entry = self._items.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if expires_at <= time.monotonic():
                del self._items[key]
                return None
            return value

    def set(self, key: str, value: Any) -> None:
        with self._lock:
            self._items[key] = (time.monotonic() + self._ttl, value)
