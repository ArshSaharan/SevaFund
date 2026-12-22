# Sessions and account recovery

How signing in works today and what it can't do. Written December 2026 against the code on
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
| No password reset and no way to change a password | It needs an email service: see the plan below |
| No route removes a moderator's role | It takes a change in the database. It works at once |

## Getting back into an account today

- **Email and password, with a Google account for the same address:** "Sign in with Google" opens the account. If the address
  was never confirmed before, the old password stops working.
- **Email and password, no Google account:** there is no way back without an operator who can change the database.
- **Mobile number only:** a code to the same number. If the number is lost, there is no way back. Don't move an account to
  another number on request without checking identity: that is the easiest way to steal one.

## Moderator accounts

In place: the role is checked on the server for every request, sessions last 12 hours, failed sign-ins are limited, promotions
are logged, and nobody can sign in as a moderator by claiming the role in a token.

Until a second step exists: one account per moderator, never shared, so that the decision log means something, and long passwords
from a password manager.

## What comes next

Sessions that the server can end, a second step for moderators, and password reset are planned in
[authentication_roadmap.md](authentication_roadmap.md). None is built: each needs a change to the database or an email service.
