# Sacred Heart automation

## Vercel deployment

Import the repository root using the Other preset and Node 24.x. Leave the output directory override off.
`vercel.json` installs with the Bun lockfile and runs `npm run build:vercel`. The build packages the Vite
site and API routing in `.vercel/output`. Keep Vercel system environment variables enabled for environment detection.

| Target | Vercel environment settings |
| --- | --- |
| Preview with sample data | Leave `PM_API_ORIGIN` unset. Protect the preview link. |
| Production URL for a demo | No variables required. Leave `PM_API_ORIGIN` unset. |
| Live portal | Set `PM_API_ORIGIN` in Production to a separate HTTPS origin such as `https://api.example.org` with no trailing slash or path. Remove `PM_DEMO`. |

Set `PM_DEMO=no` or `PM_MODE=managed` to block builds without a live API origin. Redeploy after changing settings.
Demo visitors can see and edit the same sample portfolio. Sessions and edits can disappear between requests.
Never enter real information. The demo has no scheduler, external AI, live payments, Sheets access or email delivery.

For live service, run the persistent Node server described under Pilot configuration. Set its `PM_URL` to the
public Vercel site. Keep database paths, access keys and provider secrets on that server. Vercel forwards
`/api/*` to it, including webhook requests. Use a separate test backend for any managed previews.
The Apps Script URL in `automation/sheet.ts` is already configured for the keyed import described under
Sheets handoff. It cannot serve the portal API.

Local checks on Node 24 are `npm run lint`, `npm test`, `npm run build:vercel` and `node deployment/check.mjs`.
The last command regenerates local output in demo mode. After deployment check `/api/health`, the sign-in
screen for live mode, and tenant switching in the demo. Verify provider callbacks separately before live use.

## Local review

Use Node 22.18+ and the locked dependencies (`bun install --frozen-lockfile`). Run `npm run lint`, `npm test`, `npm run build`, then `npm start`. The default server binds to loopback. It uses in-memory sample data and never contacts email or payment providers. Data resets on restart. Previous localStorage records remain untouched and are not automatically merged. Only use sample data here.

Open Tenant view to see the app as the tenant who owes rent, or open any tenant from Units. The demo gives that view its own server session, limited to one lease. Pay rent uses a demo page that sends a simulated Stripe event through the real ledger code. No card is asked for.

Demo automations run with email off. Sample data starts three weeks back, so reminders and one late fee question are already there.

## Landlord control panel

Open **Automations** from the landlord navigation or use `/?tab=automations`. Select a rule to change it and save.
Use the 30-day forecast to test saved rules or preview a rent or fee change before saving. It simulates the
next 30 property dates with no further payments on a copy of the portfolio. It cannot send mail or add charges.

- Tenant messages support automatic delivery, review first and in-app only. Rent reminders can also be switched off.
  The tenant email pause keeps automatic messages in the app, leaves drafts for review and never backfills skipped email.
  It does not pause the ledger, owner summaries or emergency escalation.
- Automatic fees need explicit confirmation and apply only to rent due from the following property day.
  Older unpaid rent still requires a decision. Turning fees off removes pending questions and leaves existing charges intact.
- The control panel shows the server's scheduling and delivery state. Changing rules does not enable a missing
  provider or scheduler. Managed settings persist in the portfolio. Demo changes can reset.

## Default rules

- Rent is charged on each lease's due day.
- Reminders go out 5 days before, on the due date, the day after, then weekly while rent is owed.
- After the grace period the landlord is asked "Did they pay another way?" In Ask first mode a fee is added only when the landlord confirms nonpayment.
- Repairs are sorted by the AI. Fire, gas, flooding and sparking are caught by plain rules in `src/lib/danger.ts`, which do not depend on the AI. The landlord is alerted at once and the backup contact after 15 minutes without an answer.
- The landlord gets one summary after 6 pm.

## Hidden for now

`src/lib/features.ts` lists every hidden feature. Each one is off in the menus, on the server and in the automations. The code and saved data are still there. Set a feature to true to bring it back, then run the tests. Tests that check hidden features are refused will need updating.

## Pilot configuration

Use one long-running production Node process, one portfolio, one property time zone and a private persistent disk. Do not use multiple replicas or an ephemeral server. Back up the SQLite file before changes. The app saves a portfolio snapshot including attachments. Monitor its size and restore from a backup in a separate test environment before onboarding tenants. Use HTTPS through a reverse proxy. Keep development servers private.

Set these variables in the private server environment. Never put access keys in client settings, email URLs, the Sheet, or source control.

| Variable | Value |
| --- | --- |
| PM_MODE | managed |
| PM_DATABASE | Private absolute path outside the project for SQLite |
| PM_IMPORT_FILE | Absolute path to a reviewed PMDatabase JSON snapshot, required only on first start |
| PM_OWNER_KEY | Unique random owner access key, at least 32 characters |
| PM_TENANT_KEYS | JSON object mapping lease IDs to unique random access keys of at least 32 characters |
| PM_ZONE | IANA property time zone. Default America/Chicago |
| PM_URL | Public HTTPS origin, no trailing slash |
| PM_BIND | Default loopback. Use 0.0.0.0 only behind an appropriately restricted proxy |
| OPENROUTER_API_KEY | Sorts repairs and may ask a follow-up question. Without it, built-in rules and one question still work |
| PM_SCHEDULE | Set to yes for the minute scheduler. It can post charges even with email off |
| PM_EMAIL_ENABLED | Set to yes only after testing with controlled recipients |
| PM_FROM, PM_OWNER_EMAIL, PM_BACKUP_EMAIL, PM_REPLY_TO | Verified sender, manager, emergency backup and dedicated receiving address |
| PM_BACKUP_MINUTES | Default 15. Use a positive integer |
| RESEND_API_KEY, RESEND_WEBHOOK_SECRET | Test account credentials first |
| STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | Test mode first. Remove these variables to turn off Checkout |

Sign-in uses a private key per lease or owner. Deliver each key separately through a trusted channel. Sessions expire after eight hours or restart. Remove expired lease keys and restart when access changes. Old demo tokens are not credentials.

## Sheets handoff

Keep existing records backed up. Retire the legacy job, public deployments and old email links before switching on the scheduler. Updating source code does not redeploy Apps Script. The updated script only exposes a keyed export. Its setup is for empty demo Sheets and can seed sample records. Do not run setup on an occupied portfolio.

For import, configure a random PM_EXPORT_KEY of at least 32 characters in Script Properties and the server. The Sacred Heart deployment is the default. Set PM_SHEET_URL to override it for another deployment. GAS_WEB_APP_URL is accepted for legacy installations. Set PM_IMPORT_FILE to a new private path and run `node automation/export-sheet.ts`. It refuses to overwrite a file. Review dates, balances, lease IDs, due days, contacts and inspection room arrays. Preserve all nine database arrays. Remove sample records. Managed mode loads that file once into a new database. Sheets is an import source. There is no live two-way sync. Backfill prior unpaid charges explicitly. The scheduler starts with the import date.

## Provider checks

1. Configure [Stripe Checkout](https://docs.stripe.com/checkout/fulfillment) and point signed events to `/api/webhooks/stripe`. Subscribe to checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired, charge.refunded and charge.dispute.created. Use a dedicated account or event destination. Try duplicate events, a declined checkout, asynchronous settlement and a partial refund. Reconcile disputes, returns and overlapping payments manually. A redirect never credits a ledger.
2. Configure [Resend incoming mail](https://resend.com/docs/dashboard/receiving/get-email-content) and [signed webhooks](https://resend.com/docs/webhooks/verify-webhooks-requests) at `/api/webhooks/mail`. Subscribe to email.received, email.delivered, email.bounced, email.failed and email.complained. Test matching and unrelated replies, automatic replies, failed sends, and backup alerts. Reading incoming mail is hidden for now, so email.received is ignored.
3. Set all addresses to test inboxes first. Enable the scheduler in a separate pilot database first. Verify upcoming, due, weekly, receipt and 6 pm summary emails. Failed or uncertain sends need review. Preview messages are never automatically released. Do not rely on email as the only emergency channel.
4. Before live use, validate local templates, timing, service rules, privacy practices and provider configuration. Formal notices stay manual. Monitor first-cycle exceptions, duplicate credits, missed escalations, failed deliveries and unresolved cases. To pause automation, stop the service and disable PM_SCHEDULE and PM_EMAIL_ENABLED. Reconcile pending provider events before restarting.
