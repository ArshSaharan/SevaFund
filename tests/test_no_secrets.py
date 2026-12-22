"""No key, password or token may be committed.  This reads every file git keeps, and names the place, never the value.

GitHub's own secret scanning is the second net: see docs/repository_protection.md.
"""
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEYS = {
    "Razorpay live key": r"rzp_live_[A-Za-z0-9]{10,}",
    "Google or Gemini key": r"AIza[0-9A-Za-z_-]{30,}|\bAQ\.[0-9A-Za-z_-]{30,}",
    "Google client secret": r"GOCSPX-[0-9A-Za-z_-]{20,}",
    "Twilio account": r"\bAC[0-9a-f]{32}\b",
    "Amazon key": r"\bAKIA[0-9A-Z]{16}\b",
    "GitHub token": r"\bgh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}",
    "private key": r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
}
# NAME=value or NAME: "value", for the settings whose value is secret.
SETTING = re.compile(r"""\b(SECRET_KEY|RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|GEMINI_API_KEY|TWILIO_AUTH_TOKEN|FAST2SMS_API_KEY
                         |SEED_\w*PASSWORD)\b["']?(?:\s*:\s*\w+)?\s*[=:]\s*["']?([^\s"'#(){}$<]{16,})""", re.X)
PLACEHOLDER = re.compile(r"REPLACE_ME|your[-_]|example|secrets\.|os\.|settings\.|\.\.\.|…", re.I)
KNOWN = {
    # A default that security.py refuses at start-up.  The file is sealed by the AI evaluation, so it stays.
    ("app/config.py", "SECRET_KEY"),
}


def findings(name, text):
    for number, line in enumerate(text.splitlines(), 1):
        for kind, pattern in KEYS.items():
            if re.search(pattern, line):
                yield f"{name}:{number}: {kind}"
        for setting, value in SETTING.findall(line):
            if not PLACEHOLDER.search(value) and (name, setting) not in KNOWN:
                yield f"{name}:{number}: a value for {setting}"


def test_no_secret_is_committed():
    tracked = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True).stdout.decode().split("\0")
    found, read = [], 0
    for name in filter(None, tracked):
        if name == "tests/test_no_secrets.py" or not (ROOT / name).is_file():
            continue
        try:
            text = (ROOT / name).read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue                                        # a picture or a font
        read += 1
        found += findings(name, text)
    assert read > 150
    assert found == []


def test_the_check_would_find_one():
    made_up = {"rzp_live_" + "a1B2" * 4: 1, "AIza" + "Sy0-" * 9: 1, "AC" + "0f" * 16: 1, "-----BEGIN RSA " + "PRIVATE KEY-----": 1,
               "SECRET_KEY=" + "k7Q" * 10: 1, 'GEMINI_API_KEY: "' + "z9" * 12 + '"': 1, "RAZORPAY_KEY_SECRET: str = '" + "p4" * 9 + "'": 1,
               "SECRET_KEY=REPLACE_ME_with_a_long_random_value": 0, "SECRET_KEY = secrets.token_urlsafe(48)": 0, "GEMINI_API_KEY=": 0}
    for line, expected in made_up.items():
        assert len(list(findings("some/file", line))) == expected, line[:16]
