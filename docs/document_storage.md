# Uploaded documents

Organisers upload estimates, reports and sometimes identity papers. They are the most private thing the site holds.

## What is accepted

| Rule | Value | Where |
|---|---|---|
| Kinds | PDF, plain text, Markdown | `app/routers/documents.py` |
| Size of one document | 20 MB. A larger request is cut off while it arrives | `documents.py`, `app/body_limit.py` |
| Per account | 100 documents and 200 MB, in all its fundraisers together | `app/services/document_storage.py` |
| Speed | 60 an hour per account | `app/services/rate_limit.py` |
| Free disk | Uploads stop below 1 GB, so that donations can still be recorded | `document_storage.py` |

The content decides, not the name: a PDF must open and have at least one page, and a text file must be readable text. A PDF
that needs a password is refused with an explanation, because neither the automatic check nor a moderator could read it.

A PDF of a few kilobytes can be made so that reading it takes hours. Each one is therefore opened by a separate process, without
the app's secrets, which is stopped after 5 seconds of processor time (`app/services/pdf_check.py`); 100 dense pages take one or
two. The automatic check, which reads the files again, runs beside the server's main loop (`app/services/automatic_check.py`), so
that a slow document doesn't hold up other visitors. Without this, one account could stop the whole site.

Files are **not** scanned for viruses. That matters once somebody can open them; today nobody can (see below).

## Where they are, and who can reach them

They are in `uploads/` beside the code, under a name the server makes up: `<owner's ID>-<random>.pdf`. The name somebody
gave the file is never used on the disk.

- **No address on the site hands out a document**, not to visitors, its owner or moderators. Moderators see its kind and title and
  what the automatic check quoted. A test fails if such an address is added.
- A fundraiser can only use documents that its organiser uploaded.
- New files can be read only by the account the server runs as. For a folder made before December 2026, run
  `chmod -R go-rwx uploads` once.
- The files are not encrypted by the app. Use an encrypted disk.

If moderators should open documents one day, that needs: a permission check on the server, an entry in the audit log for each
view, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and a virus scan.

## What is kept, and for how long

| Document | Kept | Why |
|---|---|---|
| Belongs to a fundraiser, whatever became of it: draft, waiting, published, paused, finished or rejected | **Never deleted by the app** | Evidence for the decision, for donors' questions and for fraud |
| Mentioned in the record of an automatic check | Never deleted by the app | Same |
| Uploaded, but in no fundraiser | 14 days, then `clean_uploads.py --delete` removes it | Sign-in ends after 7 days, and the form with it. After that nobody can still send the file |
| Older files without an owner in their name | Left alone | Nobody can say whose they are. Look at them by hand |

**Nothing is deleted by itself.** Until the command below is scheduled, unused documents stay.

```bash
python clean_uploads.py             # lists what would go
python clean_uploads.py --delete    # deletes it
```

It refuses to work if a fundraiser's document is missing from the folder, or a file's owner from the database. Either means the
wrong folder, the wrong database, or lost files, and then nothing can be said about what is still needed. After restoring an
older backup, don't run it before the documents and the database are from the same day again.

To run it every night, after the backup, with the same settings as the server:

```
30 3 * * *  cd /srv/sevafund && .venv/bin/python clean_uploads.py --delete >> /var/log/sevafund-uploads.log 2>&1
```

When it runs, the privacy page can say that unused documents are deleted after about two weeks. It doesn't say so now.

## To be decided by the owner

How long to keep documents of **finished and rejected** fundraisers. Keeping identity papers and medical reports for ever isn't
right, and deleting evidence too early isn't either. Ask a lawyer which periods apply to donations, tax records and personal data
in India; then the rule can be added to `clean_uploads.py`. Until then they are kept.

## Why there is no database table for documents

The owner is in the file's name, so limits and clean-up need no change to the database. The price: each upload lists the whole
folder. That takes a few milliseconds with thousands of files. With several servers, or some hundred thousand files, move the
files to private object storage and add a table (`id`, `owner_id`, `campaign_id`, `size`, `sha256`, `uploaded_at`,
`deleted_at`). It would be a new table; no existing one changes.
