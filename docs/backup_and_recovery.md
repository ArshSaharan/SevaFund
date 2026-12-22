# Backup and recovery

A plan, written December 2026. **No backup is running**, because there is no server yet. The copy and the restore below were rehearsed
with made-up data; what wasn't is listed at the end.

## What has to survive

| What | Lost means | Where |
|---|---|---|
| Database | No record of who gave what, and to whom | `DATABASE_URL` |
| `uploads/` | No evidence for fundraisers that were approved | Beside the code |
| Settings (`.env` or the server's own) | Payments stop until the keys are entered again. A new `SECRET_KEY` signs everyone out; passwords keep working | A password manager, **not** the backup |
| Code | Nothing | GitHub; note the release that is running |

## Goals

Proposals. The owner decides, because tighter ones cost more.

| | At most lost | Running again within |
|---|---|---|
| Database | 1 hour | 4 hours |
| Documents | 24 hours | 4 hours |

Razorpay keeps its own record of every payment, so money is never lost with the database. But SevaFund would not know about donations made
after the last copy: see step 6 of restoring.

## Making a copy

Recommended: [restic](https://restic.net). It encrypts before anything leaves the server, stores only what changed, checks itself and
deletes old copies by a rule. Store the copies with **another provider or in another account** than the server, in India if the lawyer
says so.

The database first, the documents second. Documents are written before the fundraiser that names them, so in this order every document that
the copied database names is in the copy too.

```bash
#!/bin/bash
# /srv/sevafund/backup.sh, run as the account that runs the server
set -euo pipefail
cd /srv/sevafund && umask 077
mkdir -p backup && rm -f backup/crowdfund.db
# Never copy the file of a running SQLite database with cp: the copy can be broken. This asks SQLite for a consistent one.
.venv/bin/python -c "import sqlite3; a = sqlite3.connect('file:crowdfund.db?mode=ro', uri=True); b = sqlite3.connect('backup/crowdfund.db'); a.backup(b)"
restic backup backup/crowdfund.db uploads
```

With PostgreSQL, use `pg_dump --format=custom` instead, or a managed database with point-in-time recovery, which also meets the goal of one hour.

| When | What |
|---|---|
| Every hour | The database alone |
| Every night | The whole script, then `clean_uploads.py --delete` ([document_storage.md](document_storage.md)) |
| Every night | A message if the last copy is older than 26 hours. A backup that stopped is worse than none, because everybody relies on it |
| Every week | `restic check --read-data-subset=10%` |
| Every three months | Restore on another machine, with the steps below, and write down how long it took |

**Kept for 35 days**, then deleted: `restic forget --keep-within 35d --prune`. A document or account that is deleted from the site is gone
from the backups 35 days later. Longer would keep people's papers after they were meant to be gone. If tax law asks for donation records to be
kept for years, export those alone.

## Who may reach it

- The repository's password and the storage key: two named people, in the password manager. Not on GitHub, not in chat. **Without the
  password a backup can't be opened by anybody.** Keep a second copy of it in another place.
- The server's own key may add copies but not delete them (object lock, or an append-only repository), so that somebody who takes over the
  server can't destroy the backups. Old copies are deleted from another computer.
- A backup holds everything the site protects: names, PAN, medical papers. Restore only to an encrypted disk, and delete a trial restore
  afterwards.
- Never restore over the running site, and never try things out with a copy of the real data.

## Restoring

1. Stop the server, or show a maintenance page. If the old disk still exists, keep it unchanged.
2. On a clean machine: the same release of the code, Python as in `.python-version`, the packages from `requirements.txt`, the settings from
   the password manager.
3. `restic restore latest --target /srv/restore`, and move `crowdfund.db` and `uploads/` into place.
4. Check, before anybody can reach it:
   ```bash
   .venv/bin/python -c "import sqlite3; d = sqlite3.connect('crowdfund.db'); print(d.execute('PRAGMA integrity_check').fetchone()[0], d.execute('PRAGMA foreign_key_check').fetchall())"   # ok []
   .venv/bin/python clean_uploads.py      # must not say that documents are missing. Without --delete it changes nothing
   ls -ld uploads                         # drwx------
   ```
5. Start it. Sign in, open a fundraiser, and compare the number of fundraisers and donations with the last known ones.
6. **Donations made after the copy.** In Razorpay's dashboard, list the payments since the time of the copy, and enter the missing ones by hand.
   The site can't do it: Razorpay's messages about orders that the database doesn't know are not recorded as donations. Until this is
   done, donors' receipts from that time say "not found".
7. Fundraisers and decisions made after the copy are gone. Tell the people concerned. Check that nothing rejected since then is public again.
8. If the server was broken into: new `SECRET_KEY`, new Razorpay, Google, Gemini and SMS keys, before going public.
9. Write down what happened, what was lost and how long it took.

## What was rehearsed, and what wasn't

On 22 December 2026, on a Mac, with a made-up site that kept accepting documents and fundraisers during the copy:

| Checked | Result |
|---|---|
| Copy of a database that is being written to, then the documents | Consistent. All 20 fundraisers from before the copy were in it, each with its document |
| Original deleted, copy restored, the checks of step 4 | Passed |
| Site started from the copy | Sign-in worked, and a session from before the restore too |
| One document removed from the restored copy | `clean_uploads.py` noticed and refused to delete anything |

**Not checked:** restic itself (encryption, retention, its own checks), storage at another provider, a real server, a large database, PostgreSQL,
reconciling with Razorpay, and the time a real restore takes. So the goals above are goals, not results.

## Two things that destroy data

- `python seed_data.py` **drops every table** of the database that `DATABASE_URL` names. It is for demonstrations. Never run it on a server.
- `python clean_uploads.py --delete` deletes documents that no fundraiser uses. Run it after the nightly copy, never before.
