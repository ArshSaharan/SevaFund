# Sign-in: what to build next

A plan, written December 2026. **Nothing here is built.** Each part changes the database or needs an outside service, so each needs
approval first. How signing in works today is in [sessions_and_account_recovery.md](sessions_and_account_recovery.md).

| Part | Solves | Needs | Order |
|---|---|---|---|
| 1. Sessions on the server | A copied sign-in works until it expires, even after signing out | One new table | First: the others use it |
| 2. Second step for moderators | One stolen password opens donors' details and approves fundraisers | Two new tables, one new key | Second, before real donors |
| 3. Password reset | Somebody who forgets a password is locked out for good | An email provider, a domain, one new table | Third, or as soon as email exists |

## 1. Sessions on the server

**New table `user_sessions`**

| Column | Meaning |
|---|---|
| `id` | Number |
| `token_hash`, unique | SHA-256 of a random 32-byte session code. A copy of the database opens no session |
| `user_id`, indexed | Whose |
| `method` | password, google or phone |
| `created_at`, `last_seen_at`, `expires_at` | `last_seen_at` is written at most once an hour, to spare the database |
| `second_step_at` | When the second step was passed; empty if it wasn't |
| `ended_at`, `ended_because` | Signed out, signed out everywhere, password changed, role changed |

No IP address and no device details: they are personal data, and nothing here needs them.

**A session's life**

1. Signing in, whichever way, makes a row and puts the code into the token as `sid`. The token stays a signed JWT in the
   `Authorization` header, so the site changes little.
2. Each request checks the signature as today, then that the session exists, has not ended and has not expired. The account is
   already read on every request; this adds one indexed lookup.
3. *Sign out* ends the row, and then clears the browser even if the server can't be reached. *Sign out everywhere* ends all rows of
   the account.
4. A changed password, a changed role and a reset second step end all sessions of the account.
5. A session is never extended. It lasts 7 days, or 12 hours for moderators, as today.
6. Ended and expired rows are deleted after 30 days.

**New routes:** `POST /api/auth/sign-out`, `POST /api/auth/sign-out-everywhere`, and `POST /api/auth/password` to change a
password, which asks for the current one.

**The browser.** The token stays in `localStorage`; the Content-Security-Policy is what protects it. A cookie that scripts can't read
would be better, but it needs the final domain, the site and the API on the same one, and protection against forged requests. Decide
that once the domain exists. The table is the same either way.

## 2. A second step for moderators

For `ADMIN` and `TRUST_REVIEWER`: a six-digit code from an authenticator app (TOTP, RFC 6238). Not by SMS: numbers can be taken over,
and it costs money. Passkeys are better still, because they can't be typed into a false site; they are tied to a domain, so they come
after it.

**New tables**

| Table | Columns |
|---|---|
| `second_steps` | `user_id` (unique), `secret` (encrypted), `confirmed_at`, `last_used_period` (a code works once) |
| `recovery_codes` | `user_id`, `code_hash`, `used_at` |

The secret must be readable by the server, so it is encrypted (AES-GCM, from `cryptography`, which is already installed) with a key of its
own, `SECOND_STEP_KEY`. That key is not in the database's backup. If it is lost, every moderator has to enrol again.

**Signing in.** After the password, Google or SMS, a moderator gets a *half session*: it lasts 5 minutes and is good for one thing, sending
the code. The right code sets `second_step_at`. `require_admin` and `require_trust_reviewer_or_admin` refuse any session without
it, so nothing depends on what the site shows. Five wrong codes end the half session. One code before and one after the
current one are accepted, for clocks that are slightly off.

**Enrolling.** At the first sign-in after the change: the site shows a QR code, made in the browser and never sent to an outside service, and
the same key as text. A correct code confirms it. Then ten recovery codes are shown once; only their hashes are stored.

**Recovering**

1. With a recovery code. It works once, and the moderator is told how many are left.
2. Without one: another administrator resets the second step, after checking the person's identity by a call to a number known from before.
   Never on the strength of an email or a message. It ends all sessions of the account and is written to the decision log.
3. The only administrator is locked out: a command on the server, which also writes to the log. **Have at least two administrators.**

**Granting the role** then needs the second step too, and there should be a route that takes it away. Today that takes a change in the database.

## 3. Password reset

**Needed first, from the owner**

| Need | Setting | Notes |
|---|---|---|
| The site's domain and public address | `PUBLIC_SITE_URL` | Links must never be built from a request's `Host` header, which a visitor can choose |
| An email provider | `MAIL_API_KEY` | Check: sends to Indian addresses reliably, reports bounces, has a data agreement, lets you cap spending |
| A sender on that domain | `MAIL_FROM` | With SPF, DKIM and DMARC, or the messages land in spam |
| A line on the privacy page naming the provider | | It will see addresses |

While any of these is missing, the feature is off: `/api/auth/methods` says so, the site shows no link, and the start-up line names it, as
Google and SMS do today.

**New table `password_resets`:** `user_id`, `code_hash` (unique), `created_at`, `expires_at`, `used_at`.

1. *Forgot password* always gives the same answer in the same time, whether or not the account exists: the message is sent after the
   answer. At most 3 an hour per address and 20 per network.
2. The link is `<PUBLIC_SITE_URL>/reset-password#<code>`. What follows `#` is never sent to a server, so it can't end up in a log.
   The code is 32 random bytes, only its hash is stored, it lasts 30 minutes, and a newer one replaces it.
3. Opening the link uses nothing up, because mail scanners open links. Only sending a new password does, once.
4. Then: the new password is stored, the address counts as confirmed, all sessions end, and a message says that the password was changed.
   Nobody is signed in automatically.
5. A moderator still needs the second step. A reset never removes it.
6. An account that only uses Google gets a message saying so. An account with only a mobile number uses the SMS code; it has no password.

The same service should then confirm addresses at registration.

## Bringing it in

**The database.** Only new tables, and `create_all` makes them at the next start. No existing row changes, so going back means running the old
version; the new tables just stay unused. The first change to an *existing* table needs a migration tool (Alembic). Back up first either way.

**Tokens from before.** They have no `sid`. Accept them for 7 days, when the last one has expired, then refuse them. For moderators refuse
them at once: they sign in again. During those 7 days *sign out everywhere* can't end an old token; changing the password can.

**A trap to avoid.** Today's code ignores fields that it doesn't know, so it would accept a half session as a full one. The version that
refuses them must be running on every server process before the first one is handed out, and going back past it must be impossible
while half sessions exist (5 minutes).

**Steps**, each with its tests, and each able to run for a while by itself:

1. The table, `sid` in new tokens, sign-out on the server.
2. Changing a password; sign out everywhere; refusing old tokens after 7 days.
3. Second step, optional for moderators. Every moderator enrols.
4. Second step required.
5. Password reset, once email works. Try it first with the team's own addresses.

**Tests that must exist before each goes live:** a token used after signing out; a half session on every administrator route; a code used
twice; a reset link used twice, late, or after a newer one; the same answer and time for an unknown address; two resets at the same moment.

## To be decided by the owner

1. May the tables be added (parts 1 and 2)?
2. Domain and email provider (part 3).
3. Who are the two or more administrators, and how does one prove who they are when locked out?
