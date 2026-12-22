# SevaFund India - AI-Verified Crowdfunding Platform

SevaFund India is a full-stack crowdfunding platform built specifically for the Indian healthcare and social cause ecosystem. It combines a FastAPI backend with an Angular 22 frontend, featuring an automated AI trust and authenticity verification pipeline, Razorpay payment processing with automated Section 80G tax receipts, Indian mobile SMS OTP authentication via Fast2SMS, Google OAuth 2.0 single sign-on, and an administrative ledger.

---

## Architecture Overview

SevaFund addresses critical challenges unique to Indian crowdfunding:

1. **Healthcare Cost Realities**: Medical treatments in premier Indian hospital networks (AIIMS, Tata Memorial, Apollo, Fortis, Max Healthcare, CMC Vellore) follow distinct cost bands (for example, Leukemia chemotherapy ranges from 3 to 25 Lakh INR). The platform validates funding goals against an Indian hospital cost matrix.
2. **Fraud Prevention**: An automated verification pipeline analyzes campaign descriptions, hospital estimates, UHID (Unique Hospital Identification) numbers, doctor credentials, and flags suspicious solicitations (such as redirecting to personal UPI accounts or unverified alternative treatments).
3. **Indian Payment Flows**: Full support for Razorpay payment checkout covering UPI (Google Pay, PhonePe, Paytm, BHIM), Netbanking across major Indian banks, and Debit/Credit cards. The platform operates on a 0% platform fee model with optional voluntary tips.
4. **Tax Compliance**: Automated generation of Section 80G tax exemption certificates under the Indian Income Tax Act, including mandatory PAN collection for high-value donations.
5. **Beneficiary Transparency**: Direct-to-hospital and beneficiary tracking so donors and administrators can inspect the exact fund recipient for every campaign.

---

## Key Features

### 1. AI Authenticity and Verification Pipeline
- **Cost Plausibility Engine (30% weight)**: Cross-checks campaign targets against standard Indian medical benchmarks across oncology, cardiology, organ transplants, critical care, and disaster relief.
- **Factual Specificity Analysis (25% weight)**: Detects verified hospital networks, attending physicians, diagnosis terms, patient UHID numbers, and geographic relevance.
- **Red Flag and Risk Scanner (25% weight)**: Flags requests attempting to divert funds to personal phone numbers, off-platform UPI handles, or unverified claims.
- **Document Verification (20% weight)**: Audits supporting hospital estimate letters, discharge summaries, Ayushman Bharat (PM-JAY) cards, and government identity proofs.
- **Automated Workflow**:
  - Score >= 80.0: Automatically approved and published as ACTIVE.
  - 50.0 <= Score < 80.0: FLAGGED for human moderator review.
  - Score < 50.0: REJECTED with detailed feedback for the organizer.

### 2. Payment Gateway and 80G Tax Deductions
- **Razorpay Integration**: Orders are created through Razorpay and stored server-side. A donation is recorded only after the server verifies the payment, and there is no simulation mode in the application.
- **Payment Methods**: Direct UPI QR and intents, Netbanking (SBI, HDFC, ICICI, Axis, PNB), and Card processing.
- **Section 80G Certificates**: Instant generation of digital tax receipts with unique registration numbers (`80G-YYYY-XXXXX`), donor PAN, and downloadable format.
- **Direct Recipient Transparency**: Every campaign clearly displays the verified beneficiary or hospital billing desk receiving the disbursements.

### 3. Authentication and Security
- **Indian Mobile OTP**: One-time password verification sent to Indian (+91) phone numbers via the Fast2SMS gateway with automatic fallback to quick SMS routes.
- **Google OAuth 2.0**: Direct sign-in using Google Identity Services (GIS) with secure backend ID token validation.
- **Role-Based Access Control**: Protected routes using JWT (JSON Web Tokens) with passlib password hashing for organizers, donors, and administrators.

### 4. Administrative Ledger and Governance
- **Donation Ledger**: Administrators can inspect complete transaction histories, including donor identities, contact numbers, PAN records, payment gateway order IDs, transaction references, and beneficiary names.
- **Campaign Review**: Real-time review queue to approve, reject, or flag campaigns with AI-generated risk rationale and document inspection.

---

## Tech Stack

- **Backend**: Python 3.14, FastAPI, SQLAlchemy, Pydantic v2, Uvicorn
- **Frontend**: Angular 22 (Standalone Components, Signals), TypeScript 6, plain CSS
- **Database**: SQLite. PostgreSQL should work through SQLAlchemy, but needs its driver in `requirements.in` and has never been tested
- **AI Engine**: Google Gemini 2.5 Flash API (with rule-based heuristic fallback)
- **SMS Gateway**: Fast2SMS API (Indian telecom routing)
- **Payment Processing**: Razorpay's API and Checkout.js
- **Authentication**: Google OAuth 2.0 (GIS) and JWT with bcrypt password hashing

---

## Project Structure

```
crowdfunding/
|-- app/
|   |-- config.py              # Environment settings and configuration
|   |-- database.py            # SQLAlchemy database engine and session
|   |-- main.py                # FastAPI application entrypoint and middleware
|   |-- models/                # SQLAlchemy database models
|   |   |-- user.py            # User and authentication model
|   |   |-- campaign.py        # Campaign, updates, and documents model
|   |   |-- donation.py        # Donations, 80G receipts, and gateway fields
|   |   `-- verification.py    # AI verification audit log model
|   |-- routers/               # API route controllers
|   |   |-- auth.py            # Register, login, SMS OTP, and Google OAuth
|   |   |-- campaigns.py       # CRUD operations, filters, and search
|   |   |-- donations.py       # Razorpay order creation, donate, webhook
|   |   |-- admin.py           # Admin review queue, metrics, donation ledger
|   |   `-- ai_assistant.py    # AI campaign generator and Q&A assistant
|   |-- schemas/               # Pydantic request and response schemas
|   `-- services/              # Business logic services
|       |-- ai_verifier.py     # AI scoring engine and Indian cost matrix
|       |-- payment_service.py # Razorpay integration, 80G receipts, fees
|       |-- sms_service.py     # Fast2SMS and Twilio SMS client
|       `-- google_auth_service.py # Google OAuth token verification
|-- frontend/
|   |-- src/
|   |   |-- app/
|   |   |   |-- components/    # Shared: header, dialog, icon, amount field, footer, logo, campaign row, fee table, route progress
|   |   |   |-- pages/         # Routed views, one folder each; the larger ones are split into components beside the page
|   |   |   `-- services/      # Angular services: auth, campaigns, donations, checkout, saved drafts, theme, scrolling
|   |   |-- index.html         # Fonts, theme bootstrap (no flash), Razorpay and Google GIS scripts
|   |   `-- styles.css         # Design tokens (light and dark) and base styles
|   |-- package.json
|   `-- angular.json
|-- tests/                     # Pytest automated test suite (17 tests)
|-- requirements.in            # Python packages the app uses; requirements.txt is the full list with checksums
|-- requirements-dev.in        # The same, plus what the tests need
|-- seed_data.py               # Database seeder with realistic Indian campaigns
|-- run.py                     # Backend development launcher
|-- .env.example               # Template environment configuration
`-- .gitignore                 # Git ignore rules for Python, Node, and secrets
```

---

## Getting Started

### Prerequisites

- Python 3.14 (`.python-version`)
- Node.js 24 LTS (24.15 or newer) and npm (`.nvmrc`)
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/ArshSaharan/SevaFund.git
cd SevaFund
```

### 2. Environment Configuration

Copy the template environment file:

```bash
cp .env.example .env
```

Configure the following variables in `.env`:

- `DATABASE_URL`: Database connection string (defaults to `sqlite:///./crowdfund.db`).
- `SECRET_KEY`: **Required.** A private random string for JWT signing, for example from `python3 -c "import secrets; print(secrets.token_urlsafe(64))"`. The application refuses to start if it is missing, shorter than 32 characters, a placeholder, or a publicly known value.
- `FAST2SMS_API_KEY` (or `TWILIO_*`): Required for phone (OTP) sign-in. The code is only ever delivered by SMS, never returned by the API; if no SMS can be sent, OTP sign-in returns 503.
- `GOOGLE_CLIENT_ID`: Google Cloud Web Client ID (Authorized JavaScript origin: `http://localhost:4200`). Required for Google sign-in: ID tokens are verified with Google's library (signature, expiry, audience and issuer) and must carry a verified email. Without it, Google sign-in returns 503 (fails closed).
- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`: required for online donations. Use Test Mode keys (`rzp_test_...`) locally, so no real money moves. Without valid keys, donation checkout returns 503 and nothing is recorded.
- `RAZORPAY_WEBHOOK_SECRET`: required for `POST /api/donations/webhook` (otherwise 503).
- `GEMINI_API_KEY`: Google Gemini API key (optional; system includes offline heuristic verifier).

### 3. Backend Setup

```bash
# Create and activate virtual environment
python3.14 -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r requirements-dev.txt

# Seed sample Indian campaigns and test users
python seed_data.py

# Start FastAPI development server
python run.py
```

The backend server runs at `http://localhost:8000`. Interactive OpenAPI documentation is available at `http://localhost:8000/docs`.

### 4. Frontend Setup

In a separate terminal:

```bash
cd frontend

# Install exactly the packages of the lockfile
npm ci

# Start Angular development server
npm start
```

The frontend application runs at `http://localhost:4200`.

#### Frontend configuration

The API address is the only setting. It lives in `frontend/src/environments/`, and `angular.json` picks the file:

| File | Used by | `apiUrl` |
|---|---|---|
| `environment.development.ts` | `npm start` | `http://localhost:8000/api` |
| `environment.ts` | `npm run build` and the tests | `/api`, on the same domain as the site |

If the API will live on another domain, put its full address in `environment.ts`. These files are compiled into the public site, so never put a secret in them; secrets belong in the backend's `.env`.

The production host must answer unknown addresses with `index.html`, so that links such as `/campaigns/1` open directly. The app then shows its own 404 page for addresses that don't exist.

---

## Running SevaFund Locally Without SMS Credits (Fast2SMS)

Email and password is the primary sign-in method; SMS (phone OTP) is optional.

1. **Configure `.env`** (copy `.env.example` first):
   - **SMS keys.** Leave `FAST2SMS_API_KEY` and the `TWILIO_*` values empty, or comment them out. The server then never contacts an SMS provider, and the *Mobile OTP* tab shows "Phone verification is temporarily unavailable".
     - If a Fast2SMS key with exhausted credits is left in place, each OTP request fails at the provider and shows the same message.
     - An OTP code is never returned by the API, shown in the browser, or written to the logs.
   - **`SECRET_KEY`.** Required: see the configuration list above.
   - **Demo passwords.** For demo accounts, set `SEED_USER_PASSWORD` and `SEED_ADMIN_PASSWORD` to private passwords of at least 12 characters.
2. **Create the demo accounts:** `python seed_data.py`. This **drops and recreates every table** in `DATABASE_URL`. It refuses to run, before touching the database, if either seed password is missing or weak, and it never prints them.
3. **Start the app:** `python run.py`, then `cd frontend && npm start`, and open `http://localhost:4200`.
4. **Sign in:** choose **Sign in**. The **Email & password** tab is selected by default. Use a seeded account, or choose *Create an account* to register.
5. **Google sign-in** is offered only when `GOOGLE_CLIENT_ID` is configured. Its ID tokens are verified with Google's library.
6. **Accounts without a password.** An account created only through phone OTP has no password, and there is no password-reset flow. To keep using SevaFund without SMS, register an email and password account.

Creating campaigns, uploading documents, requesting payouts and every admin action still require a signed-in user with the right role.

## Seed Data and Test Accounts

Running `python seed_data.py` populates the database with realistic campaigns and these accounts. Passwords come from your `.env`:

- **Admin Account**:
  - Email: `admin@crowdfund-trust.in`
  - Password: the value of `SEED_ADMIN_PASSWORD`
  - Role: Has full access to the Admin Dashboard and Donations Ledger at `/admin`.
- **Organizer Accounts**:
  - Emails: `priya.sharma@example.com`, `rahul.verma@example.com`
  - Password: the value of `SEED_USER_PASSWORD`
- **Sample Campaigns**:
  - Pediatric leukemia chemotherapy treatment at Tata Memorial Hospital, Mumbai.
  - Wayanad emergency flood relief and ration kits.
  - Knee replacement surgery estimate verification.
  - Flagged/rejected campaign for risk scoring demonstration.

---

## Linting and Tests

Run these before opening a pull request. CI runs the same commands.

| Check | Where | Command |
|---|---|---|
| Lint (TypeScript and templates) | `frontend/` | `npm run lint` (`npm run lint:fix` fixes what it can) |
| Frontend tests, once | `frontend/` | `npm run test:ci` |
| Frontend tests, on every save | `frontend/` | `npm test` |
| Production build | `frontend/` | `npm run build` |
| Backend tests | project root | `python -m pytest` |

- **Lint** uses the recommended TypeScript, Angular and template-accessibility rules (`frontend/eslint.config.js`). Any problem fails it. `angular-eslint` must stay on the same major version as Angular, and ESLint on version 9 while Angular is on 18.
- **Frontend tests** need Google Chrome. If it isn't found, set `CHROME_BIN` to its path.
- **Backend tests** use their own database and signing key, and block calls to Razorpay, SMS providers and Gemini. `test_preflight_passes_without_network` fails while anything under `app/` is uncommitted; commit first.

## Continuous Integration

`.github/workflows/ci.yml` runs on every pull request, on every push to `main`, and by hand from the **Actions** tab. Two jobs run side by side, **Frontend** (lint, tests, production build) and **Backend** (tests), and **CI passed** succeeds only if both do. It uses no secrets and never deploys or publishes anything.

To stop a pull request from being merged while a check fails, turn this on once in GitHub: **Settings > Branches > Add rule** for `main`, tick **Require status checks to pass before merging**, and choose **CI passed**.

## Errors and Access in the Frontend

- **Errors.** Pages show failed requests with `apiErrorMessage()` from `src/app/errors/api-error.ts`. It turns validation errors into sentences and never shows what a failing server said. `error.interceptor.ts` signs a visitor out when the server stops accepting their token.
- **Moderation.** `admin.guard.ts` asks the server who is signed in before `/admin` opens; anyone else gets the moderator sign-in. The guard only decides what to show. The API checks the administrator role itself on every admin request, and `tests/test_admin_permissions.py` covers every admin route.

## Larger Pages and Saved Drafts

- **Pages in parts.** The fundraiser, create and moderation pages each load their data and lay out components from their own folder. State that must survive a change of part or tab lives in a service the page provides: `create-form.service.ts`, `moderation-queue.service.ts` and `donations-ledger.service.ts`.
- **Donations.** `donation-checkout.service.ts` runs a donation from order to recorded receipt, and finishes even if the donor leaves the page. It never decides that a payment is good; the server does.
- **Saved drafts.** `draft-save.service.ts` keeps a few answers of a signed-in person's unsent fundraiser in `localStorage` for up to 14 days: the cause, who it is for, the amount, the closing date and the two tick boxes. Nothing a person writes is ever stored, because any text can describe someone's health and filtering can't make it safe. If you add a field, it must not be free text; update the notice in `create-form.service.ts` and the "On your device" part of the privacy page to match.
- **Signing out** (`AuthService.logout`) deletes the person's draft and empties an open form, in every tab. When the server ends a session (`endSession`), the form stays on screen for the same person only, so a long story isn't lost to an expired token.
- **Donations search.** `donations-ledger.service.ts` sends one request after a pause in the typing, and each new search cancels the one before.
- **Keyboard and screen readers.** `app-dialog` keeps the focus inside and gives it back. Put `appKeepFocus` on a button that is disabled while it works. Text that lights up as the page scrolls must stay readable before it does (at least 3:1 for large text, 4.5:1 for the rest).
- **Tests.** Page tests use what a visitor sees, through the helpers in `src/testing/page.ts`, so they keep working when the code behind a page moves.

---

## API Endpoints Summary

### Authentication (`/api/auth`)
- `POST /register`: Register a new organizer or donor.
- `POST /login`: Authenticate with email/password and obtain JWT.
- `POST /send-otp`: Dispatch a 6-digit SMS OTP to an Indian mobile number.
- `POST /verify-otp`: Validate SMS OTP and authenticate.
- `POST /google`: Authenticate via Google OAuth 2.0 credential token.

### Campaigns (`/api/campaigns`)
- `GET /`: List active approved campaigns with search and category filters.
- `GET /{id}`: Retrieve campaign details, updates, documents, and donor list.
- `POST /`: Submit a new campaign for automated AI verification and review.
- `POST /{id}/donate`: Process a donation, verify signature, and issue 80G receipt.

### Donations (`/api/donations`)
- `POST /create-order`: Generate a Razorpay order in INR paise.
- `POST /webhook`: Handle Razorpay asynchronous payment capture webhooks.

### Administration (`/api/admin`)
- `GET /campaigns`: Review queue for pending, flagged, and active campaigns.
- `PUT /campaigns/{id}/review`: Approve, reject, or flag campaigns with notes.
- `GET /donations`: Audit ledger displaying donor identity, PAN, amounts, and beneficiary mapping.
- `GET /metrics`: Aggregated platform statistics.

---

## Security and Compliance

- Environment variables and database credentials are excluded from version control via `.gitignore`.
- Passwords are encrypted using bcrypt.
- **Payment verification.** A donation is recorded only when every one of these checks passes:
  - the order was created by this server for the same campaign;
  - the Razorpay signature `HMAC-SHA256(key_secret, order_id|payment_id)` verifies;
  - the amount plus tip equals the order amount, and the currency is INR;
  - Razorpay reports the payment as `captured` for that order.
- **Duplicates.** Each order and each payment is recorded once; duplicates get HTTP 409, or `duplicate` for webhooks.
- **Webhooks.** They require `RAZORPAY_WEBHOOK_SECRET` and a valid `X-Razorpay-Signature`.
- **Tests.** They pay through an isolated fake gateway. They never contact Razorpay or an SMS provider, and they never see credentials from `.env`.
- Admin endpoints require a JWT signed by this server, and the account must have the administrator role in the database.
- **Publishing.** Only an administrator's decision publishes or rejects a fundraiser. The automatic check only advises. If the organiser changes a published fundraiser, it goes back to the moderators. Payments can only be started for a published one.
- **Public responses** use their own schemas (`PublicCampaignResponse`, `PublicAuditResponse`, `PublicDonationResponse`), which list every field on purpose. Add a field there only if anyone may read it, and add new public routes to `tests/test_public_privacy.py`.
- **Unapproved fundraisers** can be opened only by their organiser and by moderators (`app/services/campaign_access.py`). Anyone else gets the same "not found" answer as for a number that doesn't exist. Use `visible_campaign` in any new public route about one fundraiser.
- **Errors and logs** never repeat submitted values. Validation errors name the field and the rule (`app/errors.py`), and database errors are logged without the row.
- **Amounts** in requests use the types in `app/schemas/money.py`: at least ₹1, at most ₹100 crore, rounded to the paisa.
- **Uploaded documents** are named after their owner, and a request may only use its sender's own (`app/services/document_access.py`). An account can hold 100 documents and 200 MB. `python clean_uploads.py` lists files that no fundraiser uses, and deletes them only with `--delete` (`docs/document_storage.md`).
- **Reading documents.** Never open an uploaded PDF inside a request: `app/services/pdf_check.py` does it in a separate process with a time limit, and `run_check` (`app/services/automatic_check.py`) keeps the automatic check away from other visitors.
- **Signing key.** The app refuses to start without a private `SECRET_KEY` of at least 32 characters. Changing it signs everyone out.
- **Other websites.** `CORS_ALLOWED_ORIGINS` lists the sites on another domain that may call the API, for example `https://www.example.org`. Unset means none, which is right when the site and the API share a domain. Wildcards stop the app from starting. `python run.py` allows `http://localhost:4200` by itself; it is for development only.
- **Sign-in.** Tokens last 7 days, or 12 hours for moderators. Signing out removes them from the browser but does not cancel them on the server. When Google confirms an email address that was only typed in at registration, the old password and its sessions stop working. `docs/sessions_and_account_recovery.md` describes the limits, and `docs/authentication_roadmap.md` what comes next.
- **Rate limits** (`app/services/rate_limit.py`) cover failed sign-ins, registration, SMS codes, the automatic check, the writing tool, new fundraisers, uploads and payment orders. They end by themselves and are counted in memory, so each server process has its own count and a restart clears it.
- **Real servers.** `docs/production_deployment.md` has the settings, the start command, the proxy's headers, the limits and a checklist. Never use `run.py` there. Without `APP_ENV=development` the app counts as a real server: it refuses to start with unsafe settings (`app/deployment.py`) and hides `/docs`.
- **Content-Security-Policy.** `npm run build` writes it into the page (`frontend/tools/content-security-policy.mjs`). `npm start` has none, so try any new outside service, script or font with a production build.
- **Request sizes** are capped at 2 MB, and 21 MB for a document (`app/body_limit.py`).
- **The access log** replaces search words and receipt references with `[hidden]` (`app/access_log.py`). A new query parameter is hidden until it is listed there.
- Donor PAN numbers are secured and visible exclusively to authorized administrators for 80G statutory reporting.
