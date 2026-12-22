"""How often one person or one network may do things that are worth abusing: guessing passwords, sending SMS, using Gemini.

Counts live in this process's memory: no extra service, nothing about visitors is stored, and a restart clears them.
With several server processes each keeps its own count, so the real limit is that many times higher.

Every limit is a sliding window that frees up by itself; refused attempts don't extend it, so nobody is locked out for
longer than the window.  Limits per network are generous, because Indian mobile carriers put thousands of people behind
one address.  There is deliberately no limit per account across all networks: it would let anyone keep a moderator
locked out by failing to sign in as them.

Behind a proxy, uvicorn must be told to trust it (--forwarded-allow-ips), or all visitors count as one network.  This module
never reads X-Forwarded-For itself: anybody can send that header, and only uvicorn knows whether it came from the proxy.
"""
import hashlib
import ipaddress
import math
import threading
import time
from collections import OrderedDict, deque
from typing import Deque, List, Optional, Tuple

from fastapi import HTTPException, Request, status

from app.models.user import User

MINUTE = 60
HOUR = 60 * MINUTE
MAX_KEYS = 10_000                  # per limit; the least recently active are forgotten first


class RateLimit:
    every: List["RateLimit"] = []

    def __init__(self, limit: int, seconds: int, what: str):
        self.limit, self.seconds, self.what = limit, seconds, what
        self._times: "OrderedDict[str, Deque[float]]" = OrderedDict()
        self._lock = threading.Lock()
        RateLimit.every.append(self)

    def use(self, *who: object) -> None:
        """Counts one attempt, or refuses it with 429.  Counted before the work starts, so that many attempts at the same
        moment can't slip through together."""
        key = self._key(who)
        with self._lock:
            now = time.monotonic()
            times = self._times.setdefault(key, deque())
            self._times.move_to_end(key)
            while times and times[0] <= now - self.seconds:
                times.popleft()
            if len(times) < self.limit:
                times.append(now)
                while len(self._times) > MAX_KEYS:
                    self._times.popitem(last=False)
                return
            wait = math.ceil(times[0] + self.seconds - now)
        minutes = math.ceil(wait / MINUTE)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"{self.what} Please wait {minutes} minute{'' if minutes == 1 else 's'} and try again.",
            headers={"Retry-After": str(wait)})

    def give_back(self, *who: object) -> None:
        """Takes back the latest attempt: it turned out to be legitimate."""
        with self._lock:
            times = self._times.get(self._key(who))
            if times:
                times.pop()

    def forget(self, *who: object) -> None:
        with self._lock:
            self._times.pop(self._key(who), None)

    def clear(self) -> None:
        with self._lock:
            self._times.clear()

    @staticmethod
    def _key(who) -> str:
        """Hashed, so that memory holds no email addresses and a very long one takes no more room."""
        return hashlib.sha256(repr(who).encode("utf-8", "backslashreplace")).hexdigest()


def network(request: Request) -> str:
    """The visitor's address.  One IPv6 subscriber has a whole /64 to pick addresses from, so that counts as one."""
    host = request.client.host if request.client else "unknown"
    try:
        address = ipaddress.ip_address(host.split("%", 1)[0])
    except ValueError:
        return host
    if address.version == 6 and address.ipv4_mapped:
        return str(address.ipv4_mapped)
    return str(ipaddress.ip_network((address, 64), strict=False)) if address.version == 6 else str(address)


_SIGN_IN = "Too many failed sign-in attempts."
FAILED_SIGN_INS = RateLimit(10, 15 * MINUTE, _SIGN_IN)                # one account from one network
FAILED_SIGN_INS_NETWORK = RateLimit(100, 15 * MINUTE, _SIGN_IN)       # any accounts from one network
REGISTRATIONS = RateLimit(30, HOUR, "Too many new accounts from this network.")
SMS_CODES = RateLimit(20, HOUR, "Too many codes were requested from this network.")
SMS_GUESSES = RateLimit(60, 15 * MINUTE, "Too many codes were tried from this network.")
CHECKS = RateLimit(30, HOUR, "You have run the automatic check many times.")
WRITING = RateLimit(20, HOUR, "You have used the writing tool many times.")
NEW_FUNDRAISERS = RateLimit(10, HOUR, "You have sent many fundraisers in a short time.")
UPLOADS = RateLimit(60, HOUR, "You have uploaded many documents in a short time.")
# Generous on purpose: a fundraiser that spreads fast can bring many donors from one mobile network at once.
PAYMENTS = RateLimit(60, 10 * MINUTE, "Many payments were started from this network.")


def person(user: Optional[User], request: Request) -> Tuple[str, object]:
    """An account counts as one wherever it signs in from; visitors who are signed out count by network."""
    return ("user", user.id) if user else ("network", network(request))
