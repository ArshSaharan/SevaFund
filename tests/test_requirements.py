"""The lockfiles must match what requirements.in and requirements-dev.in ask for."""
import re
from pathlib import Path

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name

ROOT = Path(__file__).resolve().parents[1]


def wanted(name):
    lines = (line.split(" #")[0].strip() for line in (ROOT / name).read_text().splitlines())
    return [Requirement(line) for line in lines if line and not line.startswith(("#", "-r"))]


def locked(name):
    text = (ROOT / name).read_text()
    pins = re.findall(r"^([A-Za-z0-9_.-]+)==([^\s\\]+) \\\n    --hash=sha256:", text, flags=re.M)
    assert len(pins) == len(re.findall(r"^[A-Za-z0-9]", text, flags=re.M)), "every package needs an exact version and a checksum"
    return {canonicalize_name(package): version for package, version in pins}


def test_the_lockfiles_match_what_was_asked_for():
    server, tests = locked("requirements.txt"), locked("requirements-dev.txt")
    for asked, lock in ((wanted("requirements.in"), server), (wanted("requirements-dev.in"), tests)):
        assert asked and [r.name for r in asked if not r.specifier.contains(lock.get(canonicalize_name(r.name), "0"))] == []
    assert server.items() <= tests.items(), "the tests must run on the versions a server gets"
    assert "pytest" not in server
