"""Bounded per-process burst control. Shared login limits also run in Redis."""

from collections import OrderedDict, deque
from threading import Lock
from time import monotonic

from app.market.accounts import Problem, digest


class BurstLimits:
    def __init__(self):
        self.lock = Lock()
        self.clients = OrderedDict()

    def check(self, group, key, limit):
        name = (group, digest(key))
        ts = monotonic()
        with self.lock:
            events = self.clients.setdefault(name, deque())
            self.clients.move_to_end(name)
            if len(self.clients) > 8192:
                self.clients.popitem(last=False)
            while events and events[0] <= ts - 60:
                events.popleft()
            if len(events) >= limit:
                raise Problem(429, "Too many attempts. Please wait one minute.")
            events.append(ts)
