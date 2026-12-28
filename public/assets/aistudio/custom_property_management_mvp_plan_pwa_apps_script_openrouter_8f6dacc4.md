# Custom Property Management MVP Plan (PWA + Google Apps Script + OpenRouter)

**Goal:** Build a fast, installable **Progressive Web App (PWA)** for an owner-operator landlord using a decoupled frontend hosted for free, **Google Apps Script + Sheets + Drive + Gmail** as the zero-cost backend, and **OpenRouter** as the unified AI layer. This gives the client a native-feeling mobile app experience on their phone while keeping hosting costs at \$0.

> **Why decouple the PWA from Apps Script HTMLService?**
> Google Apps Script's built-in `HTMLService` runs inside a sandboxed Google iframe, which blocks `manifest.json` and Service Workers. Hosting a lightweight static PWA (on GitHub Pages, Cloudflare Pages, or Vercel) that talks to Google Apps Script as a JSON API gives you a true, installable mobile app with an app icon, splash screen, and fast UI.

## 1. Architecture Overview (Zero-Cost MVP Stack)

| Layer | Technology | Role in the MVP |
| :--- | :--- | :--- |
| **Frontend (PWA)** | **HTML5 / Tailwind CSS / Vanilla JS (or Vite + React)** | Installable mobile-first PWA (`manifest.json` + Service Worker) with separate views for the **Owner Dashboard** and **Tenant Portal**. Hosted free on Cloudflare Pages, Vercel, or GitHub Pages. |
| **Backend API & Cron** | **Google Apps Script (GAS)** | Deployed as a Web App (`doGet` / `doPost`) acting as a JSON REST API. Runs daily Time-Driven Triggers for rent charges and notices, and securely holds your API keys in `PropertiesService`. |
| **Database** | **Google Sheets** | Acts as the relational database (`PM_Database`, one tab per table). Easy for the client to inspect and export anytime. |
| **File Storage** | **Google Drive** | Stores signed lease PDFs, maintenance photos, and move-in inspection images (uploaded as base64 from the PWA to GAS, saved to Drive, and linked by URL in Sheets). |
| **Email & Notices** | **GmailApp / MailApp** | Sends automated rent reminders, late notices, maintenance updates, and owner approval emails. |
| **AI Engine** | **OpenRouter API** | Called securely from Google Apps Script via `UrlFetchApp` (`https://openrouter.ai/api/v1/chat/completions`). Gives you access to vision-capable models (e.g., Gemini Flash, Claude, GPT-4o-mini) through one API key so you can swap models anytime without rewriting code. |

## 2. Database Schema (Google Sheets Tabs)

Create a single Google Sheet named **`PM_Database`** with the following 6 tabs:

1. **`Properties_Units`**
   * `unit_id`, `property_name`, `address`, `unit_number`, `monthly_rent`, `status` (Occupied/Vacant), `shutoff_valve_location`, `utility_notes`, `appliance_notes`
2. **`Leases`**
   * `lease_id`, `unit_id`, `tenant_name`, `tenant_email`, `tenant_phone`, `tenant_token` (magic-link login key), `start_date`, `end_date`, `rent_amount`, `due_day`, `grace_days`, `late_fee_amount`, `security_deposit`, `block_online_payments` (TRUE/FALSE kill switch), `lease_pdf_url`, `lease_summary_text` (injected into OpenRouter prompts)
3. **`Rent_Ledger`** *(Append-Only)*
   * `entry_id`, `lease_id`, `date`, `type` (Charge / Payment / Late Fee / Credit), `amount`, `payment_method` (Online / Cash / Check / Zelle), `notes`, `receipt_url`
4. **`Maintenance_Tickets`**
   * `ticket_id`, `unit_id`, `lease_id`, `created_at`, `issue_summary`, `ai_triage_notes`, `urgency` (Emergency / Normal / Low), `photo_url`, `status` (New / Needs Approval / Dispatched / Resolved), `assigned_vendor`, `estimated_cost`
5. **`Vendors`**
   * `vendor_id`, `name`, `trade` (Plumbing, HVAC, Electrical, Handyman), `email`, `phone`, `notes`
6. **`Notices_Log`**
   * `notice_id`, `lease_id`, `date_sent`, `notice_type` (Reminder / Late / Pay or Quit / Renewal), `delivery_method` (Email / Door Posted), `pdf_url`, `status`

## 3. Core MVP Modules to Build for the Client Demo

### Module 1: Installable PWA Shell (Owner + Tenant Views)
* **PWA Essentials:** Includes `manifest.json` (custom app name, theme color, 192px/512px icons), a Service Worker (`sw.js`) for instant loading and offline shell caching, and an "Add to Home Screen" prompt.
* **Owner Dashboard:** KPI cards (occupancy, rent collected vs. outstanding, open tickets), unit/lease list with live balances, two-tap manual payment logging (Cash/Check/Zelle), and the **"Block Payments" Kill Switch** toggle.
* **Passwordless Tenant Portal:** Tenants open a magic link (`https://your-pwa.com/?token=XYZ`), install it to their phone, and immediately see their balance, lease docs, forms, and the AI Maintenance Chat.

### Module 2: Automated Rent Ledger & Rent Notices
* **Daily Trigger (`runDailyRentEngine`):** Runs every morning at 8:00 AM in Apps Script:
  * **1st of the month:** Appends a `Charge` row to `Rent_Ledger` for every active lease.
  * **3 days before due date:** Emails a rent reminder with the current balance and link to the Tenant Portal.
  * **After grace period:** Appends a `Late Fee` row to `Rent_Ledger` and emails an overdue notice (logged in `Notices_Log`).
* **One-Click PDF Notice Generator:** Auto-fills a Google Doc template (Late Rent, Pay or Quit, Entry Notice) with the tenant's name, unit, and exact ledger balance, exports it to PDF in Google Drive, and emails it or opens it for door posting.

### Module 3: OpenRouter AI Maintenance & Lease Chatbot
* **Secure Backend Proxy:** The PWA never holds the OpenRouter API key. The PWA sends the tenant's message (and optional photo) to your Apps Script `doPost` endpoint, which reads `OPENROUTER_API_KEY` from `PropertiesService` and calls OpenRouter.
* **Multimodal Vision Triage:** Using a fast, low-cost vision model on OpenRouter (e.g., `google/gemini-2.5-flash` or `openai/gpt-4o-mini`), the AI inspects uploaded photos of leaks, broken fixtures, or thermostats alongside the unit's `Properties_Units` notes.
* **Tier-1 Troubleshooting & Lease Q&A:**
  * Walks tenants through safe checks (GFCI reset, breaker box, thermostat batteries) before creating a ticket.
  * Answers lease-specific questions (*"Can I have a dog?"*, *"When is trash pickup?"*) using `Leases.lease_summary_text`.
* **Emergency Escalation & Vendor Dispatch:**
  * Flags emergencies (active water leak, gas smell, no heat) -> immediately replies with `shutoff_valve_location` and emails an urgent alert to the owner.
  * For normal issues -> logs a ticket in `Maintenance_Tickets`, matches a contractor from `Vendors`, and emails the owner a summary with a one-tap **"Approve & Dispatch"** link.

### Module 4: Online Self-Service Forms (Inside the PWA)
* **Online Rental Application:** Mobile-friendly form that saves applicant data to Sheets and uploads income/ID files to Google Drive.
* **Move-In / Move-Out Condition Checklist:** Room-by-room form using the phone's native camera input (`<input type="file" accept="image/*" capture="environment">`) to upload timestamped photos straight to a unit folder in Drive.
* **Notice to Vacate Form:** Logs the tenant's move-out date and notifies the owner automatically.

## 4. Rapid Build Roadmap (5-Day Demo Sprint)

* **Day 1 – Database & GAS JSON API:** Create `PM_Database` with 3–5 realistic dummy units/tenants. Build `Code.gs` with `doGet`/`doPost` routes (`getDashboard`, `logPayment`, `submitForm`, `chatAI`) and store your OpenRouter key in `PropertiesService`.
* **Day 2 – PWA Shell & Owner Dashboard:** Set up the static PWA (`index.html`, `manifest.json`, `sw.js`), deploy to Cloudflare Pages/Vercel, and wire up the Owner Dashboard, manual payment logging, and kill switch.
* **Day 3 – Automated Rent Engine & PDF Notices:** Build `runDailyRentEngine` and the Google Doc-to-PDF notice generator in Apps Script.
* **Day 4 – OpenRouter AI Chatbot & Drive Uploads:** Build the Tenant Portal chat UI with camera photo upload, connect `UrlFetchApp` to OpenRouter with structured JSON tool/output parsing, and wire up automatic ticket creation + owner email alerts.
* **Day 5 – Forms, Polish & Mobile Testing:** Add the Rental Application and Move-In Checklist forms, install the PWA on your phone, and run a full end-to-end test.

## 5. Client Demo Script (How to Show It Off)

1. **Install the App Live:** Open the PWA URL on your phone and tap **Add to Home Screen** so the client sees it launch full-screen like a native iOS/Android app.
2. **Owner Dashboard Walkthrough:** Show live rent balances, log a cash/Zelle payment in two taps, and trigger a **Late Notice PDF** that lands in Drive and Gmail immediately.
3. **Live OpenRouter AI Demo:**
   * Switch to the Tenant Portal view and ask a lease question (*"Am I allowed to have a pet?"*) -> instant lease-aware answer.
   * Snap a photo of a sink/outlet and report an issue -> AI analyzes the photo, troubleshoots, logs a ticket in Sheets, and emails the owner a dispatch approval.
4. **Show the Google Sheet:** Remind the client that they own 100% of their data with \$0/month SaaS lock-in.

## 6. Post-Demo Upgrade Path (Production Rollout)

* **Payments:** Add **Stripe Payment Links** (ACH 0.8% capped at \$5) directly into the PWA Tenant Portal and rent reminder emails.
* **SMS & Push Notifications:** Add Web Push notifications to the PWA Service Worker (free) and optionally plug **Twilio** into Apps Script for SMS rent reminders.
* **E-Signatures & Screening:** Embed **DocuSeal** or **SignWell** for leases, and link out to applicant-paid **TransUnion SmartMove** or **RentSpree** for background/credit checks.
* **Scaling:** Because the PWA frontend is already decoupled from the backend, if he grows past ~50–100 units or wants to resell the app, you can swap the Apps Script API endpoints for **Supabase (Postgres)** without rebuilding the PWA UI.