# Protecting the repository

These are settings on GitHub. None of them has been changed; an owner of the repository has to do it. The workflows were
rehearsed on a Mac in an empty environment, and have not run on GitHub yet.

## 1. Let CI run once

Open a pull request from `frontend/liquid-redesign` to `main`. GitHub can only require a check that it has seen. Wait for
**CI passed** to be green, and read the log of each job the first time.

## 2. Protect `main`

*Settings → Rules → Rulesets → New branch ruleset*, target: the default branch, enforcement: active, bypass list: empty.

| Rule | Setting |
|---|---|
| Restrict deletions | on |
| Block force pushes | on |
| Require a pull request before merging | on |
| → Required approvals | 1 with two or more people. 0 when working alone: GitHub doesn't let you approve your own |
| → Dismiss approvals when new commits are pushed | on |
| → Require conversation resolution | on |
| Require status checks to pass | on, with **CI passed** |
| → Require branches to be up to date | on |

Require only **CI passed**. It fails unless every job of the CI workflow succeeded, also when one was skipped or cancelled, so jobs
can be added later without changing this setting. Don't require **Known flaws in packages**: it runs only when a lockfile
changes, and a required check that doesn't run blocks the pull request.

## 3. Secrets

*Settings → Advanced Security*: turn on **secret scanning** and **push protection**. They refuse a push that holds a known kind of
key. `tests/test_no_secrets.py` is a second net, but it runs after the push, when the key must already be considered lost.

If a key was ever pushed: replace it at the provider first, then clean up. Deleting the commit isn't enough.

*Settings → Actions → General*: workflow permissions **read**, and approval required for workflows from outside
contributors. CI needs no secrets, so none should be stored.

## 4. What a pull request needs

- One subject, and small enough to read.
- What changed for visitors, and how it was checked. Screenshots for anything visible, at desktop and phone width.
- Tests for new behaviour. A fix comes with a test that failed before it.
- For a change to sign-in, payments, uploads or moderation: a second person reads it, or you read it again the next day.
- For a change to the database: what happens to existing rows, and how to go back.
- No personal details of real patients or donors in code, tests, screenshots or comments.

## 5. Releases

A release is a tag on `main`, so that what runs on the server has a name and the one before can be put back.

```bash
git switch main && git pull
git tag -a v1.0.0 -m "First public version"
git push origin v1.0.0
```

- `v1.2.3`: the last number for fixes, the middle one for new features, the first for changes that need work on the server
  (a new required setting, a change to the database).
- Only tag a commit whose **CI passed** is green.
- Add a tag ruleset for `v*` that restricts updates and deletions, so that a version never changes afterwards.
- Write in the release what the server needs: new settings, database changes, and the version to go back to.
