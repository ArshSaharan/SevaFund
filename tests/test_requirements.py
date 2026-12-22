"""The lockfiles must match what requirements.in and requirements-dev.in ask for."""
import re
from importlib import metadata
from pathlib import Path

import pytest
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


# What the markers in packages can ask about.  A server runs Linux; the lockfiles are often written on a Mac.
LINUX = {"sys_platform": "linux", "platform_system": "Linux", "os_name": "posix"}
MAC = {"sys_platform": "darwin", "platform_system": "Darwin", "os_name": "posix"}
COMPUTERS = {"Linux server": {**LINUX, "platform_machine": "x86_64"}, "Linux server with ARM": {**LINUX, "platform_machine": "aarch64"},
             "Mac": {**MAC, "platform_machine": "arm64"}, "Intel Mac": {**MAC, "platform_machine": "x86_64"}}


@pytest.mark.parametrize("computer", COMPUTERS)
def test_the_lockfile_is_complete_on_every_kind_of_computer(computer):
    """Regression: SQLAlchemy needs greenlet on Linux but not on Apple's processors, so a list written on a Mac lacked it."""
    lock = locked("requirements-dev.txt")
    todo = [(canonicalize_name(r.name), frozenset(r.extras)) for r in wanted("requirements.in") + wanted("requirements-dev.in")]
    seen, missing = set(), set()
    while todo:
        name, extras = todo.pop()
        if (name, extras) in seen:
            continue
        seen.add((name, extras))
        if name not in lock:
            missing.add(name)
            continue
        for needed in map(Requirement, metadata.requires(name) or []):
            if needed.marker is None or any(needed.marker.evaluate({**COMPUTERS[computer], "extra": extra}) for extra in extras | {""}):
                todo.append((canonicalize_name(needed.name), frozenset(needed.extras)))
    assert len(seen) > 30 and missing == set()
