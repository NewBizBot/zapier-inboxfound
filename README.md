# zapier-inboxfound

Official Zapier Platform CLI integration for **[InboxFound](https://inboxfound.com)** — find and live-verify B2B work email addresses against receiving mail hosts, paying only for definite answers (`found`, `valid`, or `invalid`).

## Features

- **Find Verified Work Email** (`POST /api/v1/find?wait=true`): Supply either a Full Name or split First Name + Last Name plus a company domain or messy website URL (`https://www.vercel.com/about?utm=zap` → `vercel.com`). Transparently polls `GET /api/v1/jobs/:id` on `HTTP 202` within a Zapier-safe deadline. Charged `$0.008` only when a single verified address qualifies; misses and unknowns are `$0.00`.
- **Verify Email Address** (`POST /api/v1/verify?wait=true`): Live mailbox verification including catch-all profile linkage (`status: "valid"`, `reason: "profile_linked"`) at `$0.002` per definite `valid` or `invalid` verdict (`$0.00` for unresolved `catch_all` or `unknown`).
- **Catch-All Second-Pass Mode (`$0.00` Local Short-Circuit)**: Enable **Only Verify Catch-All, Risky, or Unknown** and map your upstream verifier's `upstream_status` (ZeroBounce, NeverBounce, MillionVerifier, Emailable, Hunter, etc.). Rows already marked `valid` (`deliverable`) or `invalid` (`undeliverable`) short-circuit locally at `$0.00` without making an API request, while `catch_all`, `risky`, and `unknown` rows run live through InboxFound to rescue deliverable mailboxes.
- **Check Account Balance** (`GET /api/v1/account`): Free (`$0.00`) prepaid balance check returning `available_usd`, `estimated_finds`, `estimated_verifies`, `find_rate_usd`, `verify_rate_usd`, and active API key scopes.
- **Zapier-Native Error Handling**: Maps `401` (`RefreshAuthError` → reconnect key), `402` (clear insufficient-credit error pointing to [inboxfound.com/app/billing](https://inboxfound.com/app/billing)), and `429` (`ThrottledError` honoring `Retry-After`).
- **Automatic Daily Deduplication**: Leave **Idempotency Key** blank to use InboxFound's per-UTC-day deduplication so Zap replays return the original result at `$0.00`.

## Local Development & Verification

```bash
npm install
npm run typecheck
npm run build
npm test
```

## Deploying to Zapier (`zapier register && zapier push`)

Install the Zapier Platform CLI globally (or use `npx zapier-platform-cli`):

```bash
npm install -g zapier-platform-cli
```

Authenticate and deploy:

```bash
# 1. Log in to your Zapier developer account
zapier login

# 2. Install dependencies, compile TypeScript to lib/, and run tests
npm install
npm run typecheck
npm run build
npm test

# 3. Validate the built integration against Zapier's official schema
zapier validate

# 4. Register the app on Zapier (first time only) and push v1.0.0
zapier register "InboxFound" && zapier push

# 5. (Optional) Promote a tested version to public production after QA
zapier promote 1.0.0
```

> **Note:** `zapier register` creates a local `.zapierapprc` file with your Zapier app ID (gitignored by default). After registration, subsequent releases only require `npm run build && npm test && zapier push`.

## Authentication

1. Sign up free at [inboxfound.com](https://inboxfound.com) (includes `$4` free credit — up to 500 finds or 2,000 verifications, no credit card required).
2. Create an API key at [inboxfound.com/app/keys](https://inboxfound.com/app/keys) with both `find` and `verify` scopes enabled.
3. Paste your `ak_...` key into Zapier when connecting your InboxFound account. Zapier verifies the key against `GET /api/v1/account` at `$0.00` and labels the connection with your live balance and account ID.

## Zapier App Directory Listing Copy

- **App Title:** InboxFound
- **Tagline:** Find & live-verify B2B work emails — including catch-all domains — and pay only for definite answers.
- **Description:**
  InboxFound finds and live-verifies B2B work email addresses directly against receiving mail servers, including Google and Microsoft catch-all domains via identity linkage. Connect InboxFound to your CRM, forms, spreadsheets, and outbound sequencers to enrich new leads, run a `$0.00`-short-circuit second pass on catch-all emails flagged by other verifiers, and monitor your prepaid credit balance. You pay only for definite results (`found`, `valid`, or `invalid`) — misses, unknowns, and unresolved catch-alls cost `$0.00`.
- **Categories:**
  - Lead Management
  - Sales & CRM
  - Email Verification / Marketing Automation
- **Homepage URL:** `https://inboxfound.com`
- **Documentation URL:** `https://docs.inboxfound.com`
- **API Keys URL:** `https://inboxfound.com/app/keys`
- **Billing URL:** `https://inboxfound.com/app/billing`
- **Support Email:** `jarvis@newbizbot.ai`

## Popular Zap Recipes

### 1. Enrich New CRM Leads with Verified Work Emails
1. **Trigger:** HubSpot / Salesforce / Pipedrive — *New Contact* (or Typeform — *New Entry*).
2. **Action:** InboxFound — **Find Verified Work Email**
   - Map `first_name` + `last_name` (or `full_name`) and `domain` (company website URLs work directly).
3. **Filter by Zapier:** Only continue if `status` *(Text) Exactly matches* `found` (and optionally `confidence` matches `high`).
4. **Action:** Update CRM Contact with `email` and add prospect to your outbound campaign (Instantly, Smartlead, Apollo, Outreach).

### 2. Catch-All Second-Pass Verification (`$0.00` Short-Circuit)
Recover 25–45% of leads stranded as `catch_all`, `risky`, or `unknown` by an upstream verifier without paying twice for rows that are already `valid` or `invalid`:
1. **Trigger:** Google Sheets — *New or Updated Spreadsheet Row* (or Webhook from ZeroBounce / NeverBounce / MillionVerifier).
2. **Action:** InboxFound — **Verify Email Address**
   - `email`: Prospect email address
   - `only_catch_all_or_risky`: `true`
   - `upstream_status`: Map your primary verifier's status column (e.g., `valid`, `invalid`, `catch_all`, `risky`, `unknown`)
3. **Filter by Zapier:** Only continue if `status` *(Text) Exactly matches* `valid`.
4. **Action:** Route verified leads (including catch-all hits verified via `reason: "profile_linked"`) straight into your sequencer, while rows already `valid`/`invalid` pass through at `$0.00` (`skipped: true`).

### 3. Daily Prepaid Balance Guard (Slack / Email Alert)
1. **Trigger:** Schedule by Zapier — *Every Day* at 9:00 AM.
2. **Action:** InboxFound — **Check Account Balance** (`$0.00`).
3. **Filter by Zapier:** Only continue if `available_usd` *(Number) Less than* `10`.
4. **Action:** Slack — *Send Channel Message* with remaining `available_usd`, `estimated_finds`, `estimated_verifies`, and a direct link to [inboxfound.com/app/billing](https://inboxfound.com/app/billing).

## Support & License

- Support: [jarvis@newbizbot.ai](mailto:jarvis@newbizbot.ai)
- License: [MIT](./LICENSE)

## Local development with Bun 1.5

Use `bun install --frozen-lockfile --linker hoisted --ignore-scripts` for development. Keep the npm lockfile for Node workflows. After changing dependencies with npm, regenerate `bun.lock` with `bun pm migrate --force` and commit both lockfiles.

Run `npm test` with Vitest on Node for the CommonJS integration. Use `bun run format` to format source files.
