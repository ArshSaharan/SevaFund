# Sessions and account recovery

How signing in works today, what it can't do, and what to build next. Written December 2026 against the code on
`frontend/liquid-redesign`.

## How it works today

- Signing in returns a signed token (JWT, HS256). The browser keeps it in `localStorage` and sends it in the
  `Authorization` header. There are no cookies.
- It lasts 7 days, or 12 hours for administrators and trust reviewers (`app/services/auth_dependencies.py`).
- The server stores no list of sessions. On each request it checks the signature and dates, loads the account, and reads
  the role from the database, so a removed account or role stops working at once.
- The token carries a mark of the current password. Changing or removing the password ends every session that began before.
- Signing out deletes the token, the person's details and their unsent fundraiser from the browser, in every open tab.

## What it can't do

| Limit | Consequence |
|---|---|
| Signing out is not known to the server | A copied token keeps working until it expires |
| No "sign out everywhere" | After losing a phone, the only ways to end its session are a changed password or a new `SECRET_KEY`, which signs everybody out |
| The token is in `localStorage` | A script injected into the site could read it. None is known, and the Content-Security-Policy keeps browsers from running one |
| No password reset and no way to change a password | See "Password reset" below |
| No route removes a moderator's role | It takes a change in the database. It works at once |

## Recommended: a table of sessions

Add a table `user_sessions` with a random ID (stored hashed), the user, when it began, when it expires and when it was ended.
The token carries the ID, and each request checks that the session has not been ended. Then "Sign out" ends one session, "Sign
out everywhere" ends all of a person's, and a password reset or a change of role can do the same.

**Impact on the database.** One new table. No existing table or row changes, and `create_all` makes it at the next start, so it
could be undone by dropping it. Each signed-in request costs one more indexed lookup. Expired rows need deleting from time to
time. Tokens from before the change carry no ID: either accept them until they expire (7 days), or sign everyone out once.

This was not built yet because it changes the data model. It needs approval first.

## Password reset

It can't be finished without a way to send email, which the project doesn't have. Nothing half-built was added.

**Needed first**
1. An email provider and its API key, kept in the environment.
2. A sender address on the site's own domain, with SPF, DKIM and DMARC set up. The domain is not decided yet.
3. The site's public address as a setting, so links never depend on a request's `Host` header.
4. A line on the privacy page naming the provider.

**Then**
- "Forgot password" always gives the same answer, whether or not the account exists, and is limited per address and per network
  with `app/services/rate_limit.py`.
- The link holds a random 32-byte code. Only its hash is stored, it works once, and it expires after 30 minutes. This needs one
  new table, with the same impact as above.
- Using it proves the address, so it also sets `is_email_verified`. The password mark then ends all older sessions by itself.
- The account holder gets a message saying that the password was changed.
- The same mail service should confirm addresses at registration. Today nothing proves them until Google does.

## Getting back into an account today

- **Email and password, with a Google account for the same address:** "Sign in with Google" opens the account. If the address
  was never confirmed before, the old password stops working.
- **Email and password, no Google account:** there is no way back without an operator who can change the database.
- **Mobile number only:** a code to the same number. If the number is lost, there is no way back. Don't move an account to
  another number on request without checking identity: that is the easiest way to steal one.

## Moderator accounts

In place: the role is checked on the server for every request, sessions last 12 hours, failed sign-ins are limited, promotions
are logged, and nobody can sign in as a moderator by claiming the role in a token.

Recommended, in this order:
1. One account per moderator, never shared, so that the decision log means something.
2. A second step at sign-in for moderators: a code from an authenticator app. It needs a place to store each person's secret
   (one new table) and a recovery path agreed in advance.
3. A route that removes a moderator's role and logs it, next to the one that grants it.
4. An alert when somebody is promoted or when a moderator signs in from a new network.
