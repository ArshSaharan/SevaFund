# Running SevaFund on a real server

Written December 2026 against the code on `frontend/liquid-redesign`. The domain, the server and the proxy are not chosen yet,
so everything in `<angle brackets>` is yours to fill in. Nothing here has been deployed. The nginx example has not been run in
nginx; its headers were tested with the built site in Chrome.

## The parts

```
visitor ── https ──> proxy (nginx or similar) ──┬── the built site: plain files from frontend/dist/frontend/browser
                                                └── /api/ ──> uvicorn on 127.0.0.1:8000 ──> database, uploads/
```

Serving the site and the API from one domain is the simplest: no CORS setting is needed and `apiUrl` stays `/api`.

## Settings

Real environment variables, or a `.env` file beside `app/` that only the server's own user can read (`chmod 600 .env`).

| Setting | Needed | What happens without it |
|---|---|---|
| `SECRET_KEY` | yes: at least 32 random characters, made for this server | The app refuses to start |
| `DATABASE_URL` | yes | The app refuses to start |
| `APP_ENV` | leave it out, or `production` | Anything but `development` counts as production |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for donations: live keys (`rzp_live_…`) | Donations answer 503. With test keys the app warns at start |
| `RAZORPAY_WEBHOOK_SECRET` | for donations | A payment is lost to our records if the donor's browser closes before it reports back |
| `GOOGLE_CLIENT_ID` | for Google sign-in | Google sign-in is not offered |
| `GEMINI_API_KEY` | for the AI check and the writing tool | Local rules are used instead |
| `FAST2SMS_API_KEY` or `TWILIO_*` | for sign-in by mobile | It is shown as unavailable |
| `CORS_ALLOWED_ORIGINS` | only if the site and the API are on different domains | No other website may call the API |
| `FORWARDED_ALLOW_IPS` | only if the proxy is not on the same machine; see below | Every visitor counts as one |

The app names the features that have no keys in one line at start-up. It never prints a value.

Development settings can't slip through: the app refuses to start as a real server with `SEVAFUND_DEV_HYBRID_V4` on, with a
wildcard in `CORS_ALLOWED_ORIGINS`, or with a known, short or missing `SECRET_KEY`. `run.py` and `seed_data.py` refuse too.
`/docs` and `/openapi.json` exist in development only.

**Outside this project**
- Google Cloud Console: add `https://<your domain>` to the client ID's *Authorized JavaScript origins*. The same client ID is
  written in `frontend/src/app/components/header/sign-in-dialog.component.ts`. It is public by design.
- Razorpay Dashboard: add a webhook to `https://<your domain>/api/donations/webhook` with the same secret.

## Starting the API

```bash
pip install --require-hashes -r requirements.txt     # once for each version, in its own virtual environment (Python 3.14)
uvicorn app.main:app --host 127.0.0.1 --port 8000 --forwarded-allow-ips 127.0.0.1 --no-server-header
```

Never `python run.py`: it reloads on every change and publishes the API's documentation. Let the system start it again after a
crash or a reboot, for example with systemd, as a user that can write only to the database and `uploads/`.

### One process or several

**Start with one.** Rate limits are counted in each process's memory. With `--workers 4`, a visitor's requests are spread over
four counts, so every limit is up to four times higher, and a restart clears them. SQLite also lets only one process write at a
time. If one process is no longer enough:

1. move to a database server first (PostgreSQL needs its driver in `requirements.txt`, and the tests have only run on SQLite);
2. let the proxy hold the shared limit (`limit_req` below), or keep the counts in a shared store such as Redis. Only
   `app/services/rate_limit.py` would change.

### The visitor's address

The limits need each visitor's real address. The app never reads `X-Forwarded-For` itself, because anyone can send it. uvicorn
does, and only from the addresses in `--forwarded-allow-ips`; it then takes the last address the trusted proxy added, not one
the visitor wrote in front of it.

- Proxy on the same machine: `127.0.0.1`, as above.
- Proxy elsewhere: its address or private network, such as `10.0.0.0/8`.
- **Never `*`.** Visitors could then invent an address for each request and no limit would hold. The app refuses to start when
  `FORWARDED_ALLOW_IPS=*` is set, but it can't see the command line.
- Port 8000 must not be reachable from outside.
- Set `FORWARDED_ALLOW_IPS` in the real environment or on the command line. uvicorn reads it before the app loads `.env`.

To check it: fail to sign in 11 times from one connection, then try from a phone on mobile data. Only the first should be told
to wait.

## Building the site

```bash
cd frontend && npm ci && npm run build
```

Publish `frontend/dist/frontend/browser`. If the API has a domain of its own, put its address in
`src/environments/environment.ts` first; the build refuses one that is not `/…` or `https://…`.

### Content-Security-Policy

`npm run build` writes the policy into `index.html` (`frontend/tools/content-security-policy.mjs`), so it is there on any host.

| Allowed | Why |
|---|---|
| Our own files, and the one script inside `index.html` by its hash | The site. The script sets light or dark before the first paint |
| Scripts, frames and requests to `checkout.razorpay.com`, `api.razorpay.com`, `lumberjack.razorpay.com` | The payment window. Razorpay publishes no list; these were seen with the real script |
| `accounts.google.com/gsi/` | The Google button, as [Google documents](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) |
| Fonts from `fonts.gstatic.com` | The site's lettering |
| `style-src 'unsafe-inline'` | Angular adds each component's styles as it runs, and plain files can't carry a new nonce for each visit. It allows styles, never scripts |
| Pictures from any `https:` address | Organisers link to their own photo. That host can see who looked at the page |

There is no `unsafe-inline` or `unsafe-eval` for scripts. If a payment ever fails after Razorpay changes something, look for
"Content Security Policy" in the browser's console, and add the exact host to the script. To switch the policy off in a hurry,
build with `npx ng build`.

**Before launch, make one real payment of a small amount** on a computer and on a phone, with UPI and with a card. Banks' own
pages were not part of the tests.

## The proxy

A page can't set these headers for itself, so the proxy must.

```nginx
# Keeps searches and receipt references out of the proxy's own log. The API's log leaves them out already.
map $uri $logged_uri {
    ~^/api/donations/(create-order|webhook)$  $uri;
    ~^/api/donations/                         /api/donations/[hidden];
    default                                   $uri;
}
log_format private '$remote_addr [$time_local] "$request_method $logged_uri" $status $body_bytes_sent $request_time';

limit_req_zone $binary_remote_addr zone=api:10m rate=20r/s;

server {
    listen 443 ssl;
    server_name <your domain>;
    ssl_certificate     <path>;
    ssl_certificate_key <path>;

    access_log /var/log/nginx/sevafund.log private;
    root <path>/frontend/dist/frontend/browser;

    # A location with an add_header of its own loses all of these, so keep them here only.
    add_header Content-Security-Policy "frame-ancestors 'none'" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Cross-Origin-Opener-Policy "same-origin-allow-popups" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(self \"https://api.razorpay.com\" \"https://checkout.razorpay.com\")" always;
    # Browsers remember this. Begin with 300 seconds, and raise it to 31536000 once https has worked for a while.
    add_header Strict-Transport-Security "max-age=300" always;

    location /api/ {
        limit_req zone=api burst=60 nodelay;
        client_max_body_size 21m;                # nginx allows 1 MB by itself, which would refuse documents
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /index.html { expires -1; }       # always ask for the newest page
    location ~* \.(js|css)$ { expires 1y; try_files $uri =404; }
    location / { try_files $uri /index.html; }   # /campaigns/1 is a page of the app, not a file
}
```

- `frame-ancestors` keeps other sites from showing SevaFund in a frame, where a visitor could be tricked into clicking.
- `same-origin-allow-popups` is needed by the Google button and by banks' pages, which open in a window of their own.
- Never serve `uploads/`, the database or `.env`. They sit outside `root` above.

## Limits against abuse

| What | Limit |
|---|---|
| Failed sign-ins (password or Google) | 10 per account and network, 100 per network, in 15 minutes |
| New accounts | 30 an hour per network |
| SMS codes | 20 an hour per network, 3 per number in 10 minutes, 5 tries for each code |
| Payment orders | 60 in 10 minutes per network, because one mobile network can bring many donors at once |
| Documents | 60 an hour per account, 20 MB each; 100 documents and 200 MB per account in all |
| Automatic check, writing tool, new fundraisers | 30, 20 and 10 an hour per account |
| Size of a request | 2 MB; 21 MB for a document |

Uploads stop when less than 1 GB is free, so that a full disk doesn't stop donations from being recorded; an error in the log says
so. Documents that never end up in a fundraiser stay until `clean_uploads.py` is run: see
[document_storage.md](document_storage.md).

## Spending on Gemini and SMS

One automatic check makes several requests to Gemini: the check itself, and more for each document it reads. The limits above slow
down abuse; they don't cap the bill. Before launch:

1. Use a separate Google project for production, so that nothing else can use up its limit.
2. In Google AI Studio, open **Spend** and set a monthly
   [project spend cap](https://ai.google.dev/gemini-api/docs/billing). It takes effect with a delay of around 10 minutes, so the
   bill can go slightly over.
3. In Google Cloud Billing, add a budget that sends an alert at half the cap. An ordinary budget only alerts; it stops nothing.
4. Restrict the key to the Gemini API. If the cap is reached, the site falls back to local rules by itself.
5. Keep the SMS account prepaid with a small balance, and switch off automatic top-ups.

## Logs

- uvicorn's access log keeps the route, paging and filters. Search words and receipt references are replaced with `[hidden]`
  (`app/access_log.py`). It still holds visitors' IP addresses, which are personal details: keep it for 30 days or less.
- Errors name the kind of failure, never what somebody sent.
- If you use another server than uvicorn's own, or a log service, check that it doesn't write the full address again.

## Before the first visitor

1. Read the start-up line that names what is switched off.
2. `curl -sI https://<your domain>/` shows the six headers; `curl -s https://<your domain>/api/health` answers;
   `https://<your domain>/docs` doesn't show the API's documentation.
3. From another machine, port 8000 doesn't answer.
4. Back up the database and `uploads/` every day, encrypted, and restore a backup once to see that it works: [backup_and_recovery.md](backup_and_recovery.md).
5. If an older database is used: look for fundraisers with impossible goals, and check that each published one was approved by
   an administrator in the decision log.
6. Make the small real payment described above, and refund it.
