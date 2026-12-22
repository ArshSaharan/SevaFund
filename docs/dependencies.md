# Versions and packages

Last reviewed: December 2026.

| | Version | Gets security fixes until | Where it is set |
|---|---|---|---|
| Angular | 22 | June 2028 | `frontend/package.json` |
| TypeScript | 6.0 | Follows Angular, which accepts only this one | `frontend/package.json` |
| Node.js | 24 LTS | April 2028 | `.nvmrc` |
| Python | 3.14 | October 2030 | `.python-version` |

Dates from [endoflife.date](https://endoflife.date/angular) and the [Node.js schedule](https://github.com/nodejs/Release).

## Adding or moving a package

**Frontend.** `npm install NAME@VERSION` in `frontend/`. Move Angular one major version at a time:
`npx ng update @angular/core@23 @angular/cli@23 angular-eslint@23`. Don't use `--force` or `--legacy-peer-deps`: a refusal
means that two packages don't fit.

**Backend.** Write what the app needs in `requirements.in`, then run the two `pip-compile` commands at its top
(`pip install pip-tools`). They fill `requirements.txt` with every package, its exact version and its checksums.
`requirements-dev.txt` is the same plus the tests' own packages. A test fails if they don't match. Some packages need others
only on Linux, which a list written on a Mac leaves out; the same tests name them, and they are then added to `requirements.in`.

Afterwards run every check in the README, and look at the site: the tests don't see spacing or animation.

## When the weekly check is red

`.github/workflows/dependencies.yml` lists known flaws every Monday and when a lockfile changes. To look yourself:
`npm audit` in `frontend/`, and `pip-audit -r requirements-dev.txt --require-hashes --disable-pip`.

Ask who can reach the flaw:

1. **Anybody on the internet** (FastAPI, Starlette, uvicorn, python-multipart, h11, httptools, Angular): the same day.
2. **Anybody with an account** (pypdf reads their PDFs): within days.
3. **Answers from Google, Razorpay or Gemini** (httpx, requests, certifi, cryptography, google-auth, PyJWT): within days.
4. **Only build tools and tests** (Vite, esbuild, Karma, ESLint, pytest): with the next change. They never reach visitors, but
   they do run on developers' computers and in CI.

If there is no fix yet, write below which flaw it is, why it can wait, and when to look again. Don't silence the check.

**Accepted flaws:** none.

## Known and left as they are

- **Karma** runs the frontend tests. Its authors have stopped developing it, and Angular offers a move to Vitest
  (`ng update @angular/cli --name migrate-karma-to-vitest`). It works with Angular 22 and has no known flaws of its own, so
  this can be a change by itself.
- **`npm ls` calls `chokidar` 3 "invalid".** Karma needs version 3; a part of Angular's tools would like 6 but doesn't require
  it. `npm ci` accepts this, and nothing uses the missing part.
- **On-push components.** Angular 22 checks new components only when told. The older ones are marked `Eager` and work as
  before. The rule in `eslint.config.js` says how to move them.
- **`httpx` in the tests.** Starlette's test client will want `httpx2` one day. It only prints a warning today.
- **SQLAlchemy 2.0, Pydantic 2.13 and cryptography 50** have newer versions. They have no known flaws and get fixes, so they
  were left alone.
- **`opentelemetry-api`** arrived with FastAPI. Without its other half, which isn't installed, it sends nothing anywhere.
