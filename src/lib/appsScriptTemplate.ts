export interface AppsScriptConfigOptions {
  openRouterModel?: string;
  ownerEmail?: string;
  pwaUrl?: string;
}

function escapeJsString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

/**
 * Generates the complete, turnkey Google Apps Script (`Code.gs`) backend:
 * - `setupKeystonePM()` one-click bootstrapper: creates all 9 tabs in `PM_Database`,
 *   formats headers, seeds starter rows if empty, creates Drive folders, initializes
 *   Script Properties, and installs the daily 8:00 AM automated email/billing trigger.
 * - `runDailyRentEngine()` automated emailing & billing cron:
 *   1st of month rent charges + statement emails, 3-day-prior reminders, post-grace
 *   late fees + PDF Past-Due Notice emails, 30-day lease renewal PDF emails, and
 *   owner daily digest email.
 * - `doGet` / `doPost` JSON REST API: live dashboard sync, payment logging + receipts,
 *   payment kill switch, one-click PDF notice emailing, OpenRouter multimodal AI triage
 *   with one-tap Approve & Dispatch email links, and self-service form uploads.
 */
export function generateAppsScriptCodeGs(
  options: AppsScriptConfigOptions | string = {},
): string {
  const normalized: AppsScriptConfigOptions =
    typeof options === 'string' ? {openRouterModel: options} : options;

  const model = escapeJsString(
    normalized.openRouterModel?.trim() || 'openrouter/free',
  );
  const ownerEmail = escapeJsString(normalized.ownerEmail?.trim() || '');
  const pwaUrl = escapeJsString(
    normalized.pwaUrl?.trim() || 'https://your-keystone-pwa.pages.dev',
  );

  return `/**
 * ============================================================================
 * KEYSTONE PM — TURNKEY GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ============================================================================
 * Zero-Cost Architecture:
 *   - Database: Google Sheets ("PM_Database" — 9 structured tabs)
 *   - Storage:  Google Drive (Notices PDF, Maintenance Photos, Inspections)
 *   - Email:    Gmail / MailApp (Rent Due, Reminders, Late Notices w/ PDF,
 *               Pay or Quit, Renewal, Payment Receipts, Vendor Dispatch)
 *   - AI Layer: OpenRouter API (${model}) via PropertiesService
 *
 * QUICK SETUP (3 MINUTES):
 *   1. Open a new Google Sheet named "PM_Database" -> Extensions -> Apps Script.
 *   2. Paste this entire file into Code.gs and click Save.
 *   3. Select "setupKeystonePM" from the top function dropdown and click Run.
 *      (Authorize permissions once. This builds all tabs, Drive folders,
 *      properties, starter demo data, and the daily 8:00 AM email trigger.)
 *   4. Open Project Settings -> Script Properties -> paste your real
 *      OPENROUTER_API_KEY (and verify OWNER_EMAIL & PWA_URL).
 *   5. Click Deploy -> New deployment -> Web app -> Execute as: Me ->
 *      Who has access: Anyone -> Deploy. Paste that /exec URL into Keystone PM.
 * ============================================================================
 */

const DEFAULT_CONFIG = {
  OPENROUTER_MODEL: '${model}',
  OWNER_EMAIL: '${ownerEmail}',
  PWA_URL: '${pwaUrl}',
};

const TABS = {
  UNITS: 'Properties_Units',
  LEASES: 'Leases',
  LEDGER: 'Rent_Ledger',
  TICKETS: 'Maintenance_Tickets',
  VENDORS: 'Vendors',
  NOTICES: 'Notices_Log',
  APPLICATIONS: 'Rental_Applications',
  INSPECTIONS: 'Move_Inspections',
  VACATES: 'Vacate_Notices',
};

const SCHEMAS = {
  Properties_Units: [
    'unit_id',
    'property_name',
    'address',
    'unit_number',
    'monthly_rent',
    'status',
    'shutoff_valve_location',
    'utility_notes',
    'appliance_notes',
  ],
  Leases: [
    'lease_id',
    'unit_id',
    'tenant_name',
    'tenant_email',
    'tenant_phone',
    'tenant_token',
    'start_date',
    'end_date',
    'rent_amount',
    'due_day',
    'grace_days',
    'late_fee_amount',
    'security_deposit',
    'block_online_payments',
    'lease_pdf_url',
    'lease_summary_text',
  ],
  Rent_Ledger: [
    'entry_id',
    'lease_id',
    'date',
    'type',
    'amount',
    'payment_method',
    'notes',
    'receipt_url',
  ],
  Maintenance_Tickets: [
    'ticket_id',
    'unit_id',
    'lease_id',
    'created_at',
    'issue_summary',
    'ai_triage_notes',
    'urgency',
    'photo_url',
    'status',
    'assigned_vendor',
    'estimated_cost',
  ],
  Vendors: ['vendor_id', 'name', 'trade', 'email', 'phone', 'notes'],
  Notices_Log: [
    'notice_id',
    'lease_id',
    'date_sent',
    'notice_type',
    'delivery_method',
    'pdf_url',
    'status',
  ],
  Rental_Applications: [
    'application_id',
    'unit_id',
    'applicant_name',
    'email',
    'phone',
    'monthly_income',
    'employer',
    'desired_move_in',
    'document_name',
    'document_url',
    'submitted_at',
    'status',
  ],
  Move_Inspections: [
    'inspection_id',
    'unit_id',
    'lease_id',
    'inspection_type',
    'submitted_at',
    'tenant_signature',
    'rooms_json',
    'photo_urls',
  ],
  Vacate_Notices: [
    'vacate_id',
    'unit_id',
    'lease_id',
    'tenant_name',
    'planned_move_out_date',
    'forwarding_address',
    'reason',
    'submitted_at',
    'acknowledged',
  ],
};

/* ============================================================================
 * 1. ONE-CLICK FULL SETUP & GOOGLE SHEETS MENU
 * ============================================================================ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Keystone PM')
    .addItem('1. Run Full Setup (Tabs, Drive & 8 AM Trigger)', 'setupKeystonePM')
    .addItem('2. Run Daily Rent & Email Engine Now', 'runDailyRentEngine')
    .addItem('3. Send Test Owner Digest Email', 'sendTestOwnerEmail')
    .addToUi();
}

/**
 * Idempotent one-click bootstrapper. Safe to run multiple times without
 * deleting existing landlord records or creating duplicate triggers.
 */
function setupKeystonePM() {
  const props = PropertiesService.getScriptProperties();

  // 1. Bind to active Spreadsheet (or create PM_Database if standalone)
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    const existingId = props.getProperty('SPREADSHEET_ID');
    ss = existingId
      ? SpreadsheetApp.openById(existingId)
      : SpreadsheetApp.create('PM_Database');
  }
  props.setProperty('SPREADSHEET_ID', ss.getId());

  // 2. Create and format all 9 database tabs
  Object.keys(SCHEMAS).forEach((tabName) => {
    let sheet = ss.getSheetByName(tabName);
    if (!sheet) {
      sheet = ss.insertSheet(tabName);
    }
    const headers = SCHEMAS[tabName];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      const headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange
        .setBackground('#0F766E')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });

  // Remove default blank Sheet1 if other tabs exist
  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  // 3. Seed realistic starter rows ONLY if tabs are empty
  seedStarterDataIfEmpty_(ss);

  // 4. Create Google Drive folder structure (idempotent)
  const rootFolder = getOrCreateFolder_(DriveApp.getRootFolder(), 'Keystone PM Storage');
  const noticesFolder = getOrCreateFolder_(rootFolder, 'Notices_PDF');
  const photosFolder = getOrCreateFolder_(rootFolder, 'Maintenance_Photos');
  const formsFolder = getOrCreateFolder_(rootFolder, 'Inspections_And_Applications');
  const leasesFolder = getOrCreateFolder_(rootFolder, 'Leases_PDF');

  props.setProperty('DRIVE_FOLDER_ID', rootFolder.getId());
  props.setProperty('NOTICES_FOLDER_ID', noticesFolder.getId());
  props.setProperty('PHOTOS_FOLDER_ID', photosFolder.getId());
  props.setProperty('FORMS_FOLDER_ID', formsFolder.getId());
  props.setProperty('LEASES_FOLDER_ID', leasesFolder.getId());

  // 5. Initialize Script Properties without overwriting existing secrets
  const detectedOwnerEmail =
    props.getProperty('OWNER_EMAIL') ||
    DEFAULT_CONFIG.OWNER_EMAIL ||
    Session.getEffectiveUser().getEmail();
  props.setProperty('OWNER_EMAIL', detectedOwnerEmail);

  if (!props.getProperty('PWA_URL')) {
    props.setProperty('PWA_URL', DEFAULT_CONFIG.PWA_URL);
  }
  if (!props.getProperty('OPENROUTER_MODEL')) {
    props.setProperty('OPENROUTER_MODEL', DEFAULT_CONFIG.OPENROUTER_MODEL);
  }
  if (!props.getProperty('OPENROUTER_API_KEY')) {
    props.setProperty('OPENROUTER_API_KEY', 'REPLACE_WITH_YOUR_OPENROUTER_API_KEY');
  }
  if (!props.getProperty('APPROVAL_TOKEN')) {
    props.setProperty('APPROVAL_TOKEN', Utilities.getUuid());
  }

  // 6. Install Daily 8:00 AM Trigger for runDailyRentEngine (replace duplicates)
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    if (trigger.getHandlerFunction() === 'runDailyRentEngine') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('runDailyRentEngine')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .create();

  // 7. Send setup confirmation email to owner
  if (detectedOwnerEmail) {
    MailApp.sendEmail({
      to: detectedOwnerEmail,
      subject: 'Keystone PM Setup Complete — Automated Rent & Email Engine Active',
      htmlBody:
        '<div style="font-family:sans-serif;max-width:560px;line-height:1.6;color:#0F172A">' +
        '<h2 style="color:#0F766E;margin-bottom:8px;">Keystone PM Backend Is Ready</h2>' +
        '<p>Your zero-cost Google Sheets, Drive, and automated Gmail billing system has been configured:</p>' +
        '<ul>' +
        '<li><strong>Spreadsheet (9 tabs):</strong> <a href="' + ss.getUrl() + '">Open PM_Database</a></li>' +
        '<li><strong>Google Drive Storage:</strong> <a href="' + rootFolder.getUrl() + '">Open Keystone PM Storage</a></li>' +
        '<li><strong>Daily Email Cron:</strong> Scheduled automatically for 8:00 AM every day (<code>runDailyRentEngine</code>).</li>' +
        '</ul>' +
        '<p><strong>Final Step:</strong> Add your <code>OPENROUTER_API_KEY</code> in <em>Project Settings &rarr; Script Properties</em>, then click <strong>Deploy &rarr; New Deployment &rarr; Web App</strong> and paste the URL into your Keystone PM PWA.</p>' +
        '</div>',
    });
  }

  Logger.log('Keystone PM setup complete! Sheet: ' + ss.getUrl());
  return {
    ok: true,
    spreadsheetUrl: ss.getUrl(),
    driveFolderUrl: rootFolder.getUrl(),
    ownerEmail: detectedOwnerEmail,
  };
}

function getOrCreateFolder_(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

function seedStarterDataIfEmpty_(ss) {
  const unitsSheet = ss.getSheetByName(TABS.UNITS);
  if (unitsSheet.getLastRow() <= 1) {
    unitsSheet.getRange(2, 1, 3, SCHEMAS.Properties_Units.length).setValues([
      [
        'UNIT-101',
        'Maple Court Duplex',
        '412 Maple Court, Austin, TX 78704',
        '101',
        2150,
        'Occupied',
        'Hallway linen closet lower access panel (red quarter-turn handle).',
        'Water & trash included. Trash pickup Tuesdays at 7:00 AM.',
        'Bosch Dishwasher, Nest Thermostat, Rheem 40-gal water heater.',
      ],
      [
        'UNIT-102',
        'Maple Court Duplex',
        '412 Maple Court, Austin, TX 78704',
        '102',
        1850,
        'Occupied',
        'Under kitchen sink rear left wall; whole-unit main behind washer.',
        'Water & trash included. Tenant pays electric & gas.',
        'GE Profile Fridge, Carrier HVAC (16x25x1 filter), Honeywell Pro Thermostat.',
      ],
      [
        'UNIT-203',
        'Oakridge Fourplex',
        '880 Oakridge Drive, Austin, TX 78745',
        '203',
        1675,
        'Vacant',
        'Utility closet left of front door.',
        'Freshly painted and ready for immediate move-in.',
        'Samsung Electric Range, GE Dishwasher, Schlage smart lock.',
      ],
    ]);
  }

  const leasesSheet = ss.getSheetByName(TABS.LEASES);
  if (leasesSheet.getLastRow() <= 1) {
    const ownerFallback = Session.getEffectiveUser().getEmail() || 'tenant@example.com';
    leasesSheet.getRange(2, 1, 2, SCHEMAS.Leases.length).setValues([
      [
        'LSE-101',
        'UNIT-101',
        'Maya Lin',
        ownerFallback,
        '(512) 555-0148',
        'MAYA-101K',
        '2026-03-01',
        '2027-02-28',
        2150,
        1,
        5,
        75,
        2150,
        false,
        '',
        'Pets: Up to 1 dog or cat under 45 lbs allowed with $300 refundable deposit and $25/mo pet rent. Trash pickup Tuesdays 7 AM. Rent due 1st; $75 late fee after 5-day grace period.',
      ],
      [
        'LSE-102',
        'UNIT-102',
        'Marcus Vance',
        ownerFallback,
        '(512) 555-0192',
        'MARCUS-102V',
        '2026-05-01',
        '2027-04-30',
        1850,
        1,
        5,
        75,
        1850,
        false,
        '',
        'Pets: 1 indoor cat allowed with $250 deposit. Rent due 1st; $75 late fee after 5-day grace period. 30-day written notice to vacate.',
      ],
    ]);
  }

  const vendorsSheet = ss.getSheetByName(TABS.VENDORS);
  if (vendorsSheet.getLastRow() <= 1) {
    const ownerFallback = Session.getEffectiveUser().getEmail() || 'vendor@example.com';
    vendorsSheet.getRange(2, 1, 4, SCHEMAS.Vendors.length).setValues([
      ['VND-01', 'River City Plumbing', 'Plumbing', ownerFallback, '(512) 555-0811', '24/7 emergency line. $95 trip fee waived on repair.'],
      ['VND-02', 'Lone Star Air & Heat', 'HVAC', ownerFallback, '(512) 555-0824', 'Carrier & Trane certified. Same-day heat/AC calls.'],
      ['VND-03', 'Brightline Electric Co.', 'Electrical', ownerFallback, '(512) 555-0855', 'Licensed master electrician for GFCI & breakers.'],
      ['VND-04', 'Carlos Mendez Handyman', 'Handyman', ownerFallback, '(512) 555-0899', 'General repairs, drywall, doors, locks. $75/hr.'],
    ]);
  }
}

/* ============================================================================
 * 2. CONFIG, SPREADSHEET & BALANCE HELPERS
 * ============================================================================ */

function getConfig_() {
  const props = PropertiesService.getScriptProperties();
  return {
    SPREADSHEET_ID: props.getProperty('SPREADSHEET_ID') || '',
    OPENROUTER_API_KEY: props.getProperty('OPENROUTER_API_KEY') || '',
    OPENROUTER_MODEL: props.getProperty('OPENROUTER_MODEL') || DEFAULT_CONFIG.OPENROUTER_MODEL,
    OWNER_EMAIL: props.getProperty('OWNER_EMAIL') || DEFAULT_CONFIG.OWNER_EMAIL || Session.getEffectiveUser().getEmail(),
    PWA_URL: (props.getProperty('PWA_URL') || DEFAULT_CONFIG.PWA_URL).replace(/\\/+$/, ''),
    DRIVE_FOLDER_ID: props.getProperty('DRIVE_FOLDER_ID') || '',
    NOTICES_FOLDER_ID: props.getProperty('NOTICES_FOLDER_ID') || '',
    PHOTOS_FOLDER_ID: props.getProperty('PHOTOS_FOLDER_ID') || '',
    FORMS_FOLDER_ID: props.getProperty('FORMS_FOLDER_ID') || '',
    APPROVAL_TOKEN: props.getProperty('APPROVAL_TOKEN') || '',
  };
}

function getSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const cfg = getConfig_();
  if (!cfg.SPREADSHEET_ID) {
    throw new Error('SPREADSHEET_ID missing. Run setupKeystonePM() once first.');
  }
  return SpreadsheetApp.openById(cfg.SPREADSHEET_ID);
}

function readSheetObjects_(ss, tabName) {
  const sheet = ss.getSheetByName(tabName);
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1).map((row, idx) => {
    const obj = { _rowIndex: idx + 2 };
    headers.forEach((h, colIdx) => {
      let val = row[colIdx];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      obj[h] = val;
    });
    return obj;
  });
}

function stripInternalKeys_(rows) {
  return rows.map((row) => {
    const clean = {};
    Object.keys(row).forEach((k) => {
      if (k !== '_rowIndex') clean[k] = row[k];
    });
    return clean;
  });
}

function calculateLeaseBalance_(leaseId, ledgerRows) {
  let bal = 0;
  ledgerRows.forEach((entry) => {
    if (String(entry.lease_id) !== String(leaseId)) return;
    const amt = Number(entry.amount) || 0;
    if (entry.type === 'Charge' || entry.type === 'Late Fee') {
      bal += amt;
    } else if (entry.type === 'Payment' || entry.type === 'Credit') {
      bal -= amt;
    }
  });
  return Math.round(bal * 100) / 100;
}

function formatMoney_(amount) {
  const num = Math.max(0, Number(amount) || 0);
  return '$' + num.toFixed(2).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
}

function escapeHtml_(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/* ============================================================================
 * 3. AUTOMATED PDF NOTICE GENERATOR (SAVED TO GOOGLE DRIVE)
 * ============================================================================ */

function createNoticePdf_(noticeType, unit, lease, balance, dateIso) {
  const cfg = getConfig_();
  const formattedBalance = formatMoney_(balance);
  const rentStr = formatMoney_(lease.rent_amount);
  const lateFeeStr = formatMoney_(lease.late_fee_amount);
  const portalLink = cfg.PWA_URL + '/?token=' + encodeURIComponent(lease.tenant_token || '');

  const copyMap = {
    Reminder: {
      title: 'Upcoming Rent Payment Reminder',
      subtitle: 'Courtesy Statement of Account',
      paragraphs: [
        'Dear ' + lease.tenant_name + ', this is a courtesy reminder that your monthly rent of ' + rentStr + ' for ' + unit.property_name + ', Unit ' + unit.unit_number + ' is due on day ' + lease.due_day + ' of the month.',
        'Your current ledger balance is ' + formattedBalance + '. Payments received after the ' + lease.grace_days + '-day grace period incur a ' + lateFeeStr + ' late fee per your lease agreement.',
        'View your balance or submit maintenance requests anytime at: ' + portalLink,
      ],
    },
    Late: {
      title: 'Notice of Past-Due Rent',
      subtitle: 'Formal Delinquency Statement',
      paragraphs: [
        'Dear ' + lease.tenant_name + ', our records show that rent for ' + unit.property_name + ', Unit ' + unit.unit_number + ' (' + unit.address + ') was not received in full within your ' + lease.grace_days + '-day grace period.',
        'As of ' + dateIso + ', your total unpaid balance—including applicable late fees—is ' + formattedBalance + '.',
        'Please remit full payment immediately to avoid formal statutory demand proceedings. If you have already paid via check or Zelle, please reply with your confirmation number.',
      ],
    },
    'Pay or Quit': {
      title: '3-Day Notice to Pay Rent or Vacate',
      subtitle: 'Statutory Demand for Possession',
      paragraphs: [
        'TO: ' + lease.tenant_name + ' and all occupants in possession of ' + unit.address + ', Unit ' + unit.unit_number + '.',
        'PLEASE TAKE NOTICE that you are indebted to the Landlord in the amount of ' + formattedBalance + ' for past-due rent and accrued charges under your lease dated ' + lease.start_date + '.',
        'Within THREE (3) days after delivery of this notice, you are required to pay the full amount stated above or surrender possession of the premises. Partial payments may not be accepted while this notice is active.',
      ],
    },
    Renewal: {
      title: 'Lease Renewal Offer & Notice',
      subtitle: '30-Day Term Expiration Notice',
      paragraphs: [
        'Dear ' + lease.tenant_name + ', your current lease for ' + unit.property_name + ', Unit ' + unit.unit_number + ' concludes on ' + lease.end_date + '.',
        'We appreciate having you as a resident and are pleased to offer a 12-month lease renewal at ' + rentStr + '/month under your current terms.',
        'Please reply to confirm renewal or submit a 30-day Notice to Vacate inside your Tenant Portal (' + portalLink + ').',
      ],
    },
    'Entry Notice': {
      title: '24-Hour Notice of Intent to Enter',
      subtitle: 'Scheduled Inspection / Maintenance Access',
      paragraphs: [
        'Dear ' + lease.tenant_name + ', management or an authorized contractor will enter ' + unit.property_name + ', Unit ' + unit.unit_number + ' at least 24 hours from the date of this notice.',
        'Purpose of entry: Scheduled preventive maintenance, inspection, or requested service work.',
        'If you have pets inside or need an alternate window, reply to this email or message us inside your Tenant Portal.',
      ],
    },
  };

  const tpl = copyMap[noticeType] || copyMap.Late;
  const paragraphsHtml = tpl.paragraphs
    .map((p) => '<p style="margin:0 0 14px 0;line-height:1.6;color:#334155;">' + escapeHtml_(p) + '</p>')
    .join('');

  const html =
    '<!doctype html><html><head><meta charset="utf-8"></head>' +
    '<body style="font-family:Helvetica,Arial,sans-serif;padding:40px;color:#0F172A;">' +
    '<div style="border-bottom:2px solid #0F766E;padding-bottom:16px;margin-bottom:24px;display:flex;justify-content:space-between;">' +
    '<div><div style="font-size:11px;font-weight:bold;letter-spacing:1.2px;color:#0F766E;">KEYSTONE PROPERTY MANAGEMENT</div>' +
    '<h1 style="margin:6px 0 4px 0;font-size:22px;">' + escapeHtml_(tpl.title) + '</h1>' +
    '<div style="font-size:13px;color:#64748B;">' + escapeHtml_(tpl.subtitle) + '</div></div>' +
    '<div style="text-align:right;font-size:12px;color:#475569;">Date: ' + escapeHtml_(dateIso) + '<br/>Unit ' + escapeHtml_(unit.unit_number) + '</div>' +
    '</div>' +
    '<table style="width:100%;border-collapse:collapse;margin-bottom:24px;background:#F8FAFC;border:1px solid #E2E8F0;">' +
    '<tr><td style="padding:14px;"><strong>Resident:</strong> ' + escapeHtml_(lease.tenant_name) + '<br/><span style="font-size:12px;color:#64748B;">' + escapeHtml_(unit.address) + '</span></td>' +
    '<td style="padding:14px;text-align:right;"><span style="font-size:11px;color:#64748B;">LEDGER BALANCE DUE</span><br/><strong style="font-size:22px;">' + escapeHtml_(formattedBalance) + '</strong></td></tr>' +
    '</table>' +
    paragraphsHtml +
    '<div style="margin-top:40px;padding-top:16px;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">' +
    'Generated automatically by Keystone PM · Lease ' + escapeHtml_(lease.lease_id) + ' · Unit ' + escapeHtml_(unit.unit_id) +
    '</div></body></html>';

  const safeType = String(noticeType).replace(/[^a-zA-Z0-9]+/g, '_');
  const filename = dateIso + '_' + safeType + '_Unit_' + unit.unit_number + '.pdf';
  const pdfBlob = Utilities.newBlob(html, 'text/html', filename.replace('.pdf', '.html'))
    .getAs('application/pdf')
    .setName(filename);

  const folder = cfg.NOTICES_FOLDER_ID
    ? DriveApp.getFolderById(cfg.NOTICES_FOLDER_ID)
    : DriveApp.getRootFolder();
  const file = folder.createFile(pdfBlob);

  return {
    blob: pdfBlob,
    url: file.getUrl(),
    fileId: file.getId(),
    filename: filename,
    title: tpl.title,
    paragraphs: tpl.paragraphs,
  };
}

function sendNoticeEmail_(noticeType, unit, lease, balance, dateIso, deliveryMethod) {
  const ss = getSpreadsheet_();
  const cfg = getConfig_();
  const pdf = createNoticePdf_(noticeType, unit, lease, balance, dateIso);
  const portalLink = cfg.PWA_URL + '/?token=' + encodeURIComponent(lease.tenant_token || '');
  const method = deliveryMethod || 'Email';

  if (method === 'Email' && lease.tenant_email) {
    const subject =
      noticeType === 'Late' || noticeType === 'Pay or Quit'
        ? '[Action Required] ' + pdf.title + ' — Unit ' + unit.unit_number
        : pdf.title + ' — ' + unit.property_name + ' Unit ' + unit.unit_number;

    const htmlBody =
      '<div style="font-family:sans-serif;max-width:580px;color:#0F172A;line-height:1.6;">' +
      '<h2 style="color:#0F766E;margin-bottom:6px;">' + escapeHtml_(pdf.title) + '</h2>' +
      '<p style="font-size:13px;color:#64748B;margin-top:0;">' + escapeHtml_(unit.property_name) + ' · Unit ' + escapeHtml_(unit.unit_number) + ' · Balance Due: <strong>' + escapeHtml_(formatMoney_(balance)) + '</strong></p>' +
      pdf.paragraphs.map((p) => '<p>' + escapeHtml_(p) + '</p>').join('') +
      '<p style="margin-top:20px;"><a href="' + portalLink + '" style="display:inline-block;background:#0F766E;color:#FFFFFF;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;">Open Tenant Portal</a></p>' +
      '<p style="font-size:12px;color:#64748B;margin-top:24px;">An official PDF copy is attached to this email for your records.</p>' +
      '</div>';

    MailApp.sendEmail({
      to: lease.tenant_email,
      subject: subject,
      body: pdf.paragraphs.join('\\n\\n') + '\\n\\nTenant Portal: ' + portalLink,
      htmlBody: htmlBody,
      attachments: [pdf.blob],
    });
  }

  const noticeId = 'NTC-' + Date.now();
  const status = method === 'Email' ? 'Sent' : 'Ready to Post';
  ss.getSheetByName(TABS.NOTICES).appendRow([
    noticeId,
    lease.lease_id,
    dateIso,
    noticeType,
    method,
    pdf.url,
    status,
  ]);

  return { notice_id: noticeId, pdf_url: pdf.url, status: status };
}

/* ============================================================================
 * 4. AUTOMATED DAILY 8:00 AM RENT & EMAILING ENGINE (CRON)
 * ============================================================================ */

/**
 * Runs automatically every morning at 8:00 AM via time-driven trigger:
 *   1. On due_day (1st): posts Monthly Rent charge + emails Rent Due Statement.
 *   2. 3 days prior (28th): emails Rent Reminder + logs to Notices_Log.
 *   3. Past grace period (due_day + grace_days): applies Late Fee + generates
 *      Past-Due Notice PDF in Drive + emails tenant with PDF attached.
 *   4. 30 days prior to lease end_date: emails Renewal Offer PDF.
 *   5. Emails Owner a daily digest whenever actions were executed.
 */
function runDailyRentEngine(overrideDateIso) {
  const ss = getSpreadsheet_();
  const cfg = getConfig_();
  const tz = Session.getScriptTimeZone();
  const today = overrideDateIso ? new Date(overrideDateIso + 'T08:00:00') : new Date();
  const dateIso = overrideDateIso || Utilities.formatDate(today, tz, 'yyyy-MM-dd');
  const yearMonth = dateIso.slice(0, 7);
  const day = Number(dateIso.slice(8, 10));
  const monthLabel = Utilities.formatDate(today, tz, 'MMM yyyy');

  const units = readSheetObjects_(ss, TABS.UNITS);
  const leases = readSheetObjects_(ss, TABS.LEASES);
  const ledgerRows = readSheetObjects_(ss, TABS.LEDGER);
  const noticesRows = readSheetObjects_(ss, TABS.NOTICES);

  const ledgerSheet = ss.getSheetByName(TABS.LEDGER);
  const report = {
    runDate: dateIso,
    chargesCreated: 0,
    remindersSent: 0,
    lateFeesApplied: 0,
    lateNoticesEmailed: 0,
    renewalsEmailed: 0,
    details: [],
  };

  leases.forEach((lease) => {
    if (!lease.lease_id) return;
    if (lease.start_date && dateIso < String(lease.start_date)) return;
    if (lease.end_date && dateIso > String(lease.end_date)) return;

    const unit = units.find((u) => String(u.unit_id) === String(lease.unit_id)) || {
      unit_id: lease.unit_id,
      property_name: 'Property',
      address: '',
      unit_number: lease.unit_id,
    };

    const dueDay = Number(lease.due_day) || 1;
    const graceDays = Number(lease.grace_days) || 5;
    const lateFeeAmount = Number(lease.late_fee_amount) || 75;
    const rentAmount = Number(lease.rent_amount) || 0;

    // A) 1st of month / Due Day -> Post Monthly Rent Charge + Email Statement
    if (day === dueDay) {
      const alreadyCharged = ledgerRows.some(
        (e) =>
          String(e.lease_id) === String(lease.lease_id) &&
          e.type === 'Charge' &&
          String(e.date).startsWith(yearMonth),
      );

      if (!alreadyCharged) {
        const entryId = 'LED-' + Date.now() + '-' + report.chargesCreated;
        const newRow = {
          entry_id: entryId,
          lease_id: lease.lease_id,
          date: dateIso,
          type: 'Charge',
          amount: rentAmount,
          payment_method: 'System',
          notes: 'Monthly Rent — ' + monthLabel,
          receipt_url: '',
        };
        ledgerSheet.appendRow([
          newRow.entry_id,
          newRow.lease_id,
          newRow.date,
          newRow.type,
          newRow.amount,
          newRow.payment_method,
          newRow.notes,
          newRow.receipt_url,
        ]);
        ledgerRows.push(newRow);
        report.chargesCreated += 1;

        const liveBal = calculateLeaseBalance_(lease.lease_id, ledgerRows);
        if (lease.tenant_email) {
          const portalLink = cfg.PWA_URL + '/?token=' + encodeURIComponent(lease.tenant_token || '');
          MailApp.sendEmail({
            to: lease.tenant_email,
            subject: 'Rent Statement Posted (' + monthLabel + ') — Unit ' + unit.unit_number,
            htmlBody:
              '<div style="font-family:sans-serif;max-width:560px;line-height:1.6;color:#0F172A;">' +
              '<h2 style="color:#0F766E;">Monthly Rent Due — ' + escapeHtml_(monthLabel) + '</h2>' +
              '<p>Hi ' + escapeHtml_(lease.tenant_name) + ', your monthly rent of <strong>' + formatMoney_(rentAmount) + '</strong> for Unit ' + escapeHtml_(unit.unit_number) + ' has been posted.</p>' +
              '<p><strong>Total Balance Due:</strong> ' + formatMoney_(liveBal) + ' (grace period ends after day ' + (dueDay + graceDays - 1) + ').</p>' +
              '<p><a href="' + portalLink + '" style="display:inline-block;background:#0F766E;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold;">Open Tenant Portal</a></p>' +
              '</div>',
          });
        }
        report.details.push('Posted ' + formatMoney_(rentAmount) + ' rent charge & emailed statement to ' + lease.tenant_name + '.');
      }
    }

    // B) 3 Days Prior to Due Date -> Automated Rent Reminder Email
    const reminderDay = dueDay <= 3 ? 28 : dueDay - 3;
    if (day === reminderDay) {
      const alreadyReminded = noticesRows.some(
        (n) =>
          String(n.lease_id) === String(lease.lease_id) &&
          n.notice_type === 'Reminder' &&
          String(n.date_sent) === dateIso,
      );
      if (!alreadyReminded) {
        const currentBal = calculateLeaseBalance_(lease.lease_id, ledgerRows);
        sendNoticeEmail_('Reminder', unit, lease, currentBal > 0 ? currentBal : rentAmount, dateIso, 'Email');
        report.remindersSent += 1;
        report.details.push('Emailed upcoming rent reminder to ' + lease.tenant_name + '.');
      }
    }

    // C) Past Grace Period -> Apply Late Fee + Generate PDF + Email Past-Due Notice
    if (day >= dueDay + graceDays) {
      const currentBal = calculateLeaseBalance_(lease.lease_id, ledgerRows);
      const alreadyChargedLate = ledgerRows.some(
        (e) =>
          String(e.lease_id) === String(lease.lease_id) &&
          e.type === 'Late Fee' &&
          String(e.date).startsWith(yearMonth),
      );

      if (currentBal > 0 && !alreadyChargedLate) {
        const feeEntryId = 'LED-LATE-' + Date.now() + '-' + report.lateFeesApplied;
        const feeRow = {
          entry_id: feeEntryId,
          lease_id: lease.lease_id,
          date: dateIso,
          type: 'Late Fee',
          amount: lateFeeAmount,
          payment_method: 'System',
          notes: 'Automated Late Fee — ' + monthLabel + ' (past ' + graceDays + '-day grace period)',
          receipt_url: '',
        };
        ledgerSheet.appendRow([
          feeRow.entry_id,
          feeRow.lease_id,
          feeRow.date,
          feeRow.type,
          feeRow.amount,
          feeRow.payment_method,
          feeRow.notes,
          feeRow.receipt_url,
        ]);
        ledgerRows.push(feeRow);
        report.lateFeesApplied += 1;

        const updatedBalance = calculateLeaseBalance_(lease.lease_id, ledgerRows);
        sendNoticeEmail_('Late', unit, lease, updatedBalance, dateIso, 'Email');
        report.lateNoticesEmailed += 1;
        report.details.push(
          'Applied ' + formatMoney_(lateFeeAmount) + ' late fee & emailed Past-Due PDF Notice to ' + lease.tenant_name + ' (balance ' + formatMoney_(updatedBalance) + ').',
        );
      }
    }

    // D) 30 Days Before Lease Expiration -> Renewal Notice PDF Email
    if (lease.end_date) {
      const endMs = new Date(String(lease.end_date) + 'T08:00:00').getTime();
      const daysRemaining = Math.round((endMs - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysRemaining === 30) {
        const alreadySentRenewal = noticesRows.some(
          (n) => String(n.lease_id) === String(lease.lease_id) && n.notice_type === 'Renewal',
        );
        if (!alreadySentRenewal) {
          const bal = calculateLeaseBalance_(lease.lease_id, ledgerRows);
          sendNoticeEmail_('Renewal', unit, lease, bal, dateIso, 'Email');
          report.renewalsEmailed += 1;
          report.details.push('Emailed 30-day Lease Renewal PDF to ' + lease.tenant_name + '.');
        }
      }
    }
  });

  // E) Email Owner Daily Rollup Digest if anything ran
  if (report.details.length > 0 && cfg.OWNER_EMAIL) {
    MailApp.sendEmail({
      to: cfg.OWNER_EMAIL,
      subject: 'Keystone PM Daily Rent Engine Report (' + dateIso + ')',
      htmlBody:
        '<div style="font-family:sans-serif;max-width:560px;line-height:1.6;color:#0F172A;">' +
        '<h2 style="color:#0F766E;">Daily Rent & Email Engine Summary</h2>' +
        '<p><strong>Date:</strong> ' + dateIso + '<br/>' +
        'Charges Posted: ' + report.chargesCreated + ' · Reminders Sent: ' + report.remindersSent + ' · Late Fees & Past-Due PDFs: ' + report.lateFeesApplied + ' · Renewals: ' + report.renewalsEmailed + '</p>' +
        '<ul>' + report.details.map((d) => '<li>' + escapeHtml_(d) + '</li>').join('') + '</ul>' +
        '</div>',
    });
  }

  return report;
}

function sendTestOwnerEmail() {
  const cfg = getConfig_();
  MailApp.sendEmail({
    to: cfg.OWNER_EMAIL,
    subject: 'Keystone PM — Email Delivery Verified',
    body: 'Your Keystone PM Google Apps Script automated emailing engine is connected and ready.',
  });
}

/* ============================================================================
 * 5. WEB APP REST API (doGet & doPost) + ONE-TAP VENDOR DISPATCH
 * ============================================================================ */

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'getDashboard';
  const ss = getSpreadsheet_();

  // One-tap "Approve & Dispatch" button clicked directly inside Owner's email
  if (action === 'approveDispatch') {
    const cfg = getConfig_();
    const ticketId = e.parameter.ticket_id;
    const token = e.parameter.token;
    if (!token || token !== cfg.APPROVAL_TOKEN) {
      return HtmlService.createHtmlOutput('<h3>Unauthorized dispatch link.</h3>');
    }
    const result = dispatchTicketById_(ss, ticketId);
    return HtmlService.createHtmlOutput(
      '<div style="font-family:sans-serif;max-width:480px;margin:40px auto;padding:24px;border:1px solid #E2E8F0;border-radius:12px;">' +
      '<h2 style="color:#0F766E;">Vendor Dispatched</h2>' +
      '<p>' + escapeHtml_(result.message) + '</p>' +
      '</div>',
    );
  }

  if (action === 'getDashboard') {
    return jsonResponse_({
      ok: true,
      properties_units: stripInternalKeys_(readSheetObjects_(ss, TABS.UNITS)),
      leases: stripInternalKeys_(readSheetObjects_(ss, TABS.LEASES)),
      rent_ledger: stripInternalKeys_(readSheetObjects_(ss, TABS.LEDGER)),
      maintenance_tickets: stripInternalKeys_(readSheetObjects_(ss, TABS.TICKETS)),
      vendors: stripInternalKeys_(readSheetObjects_(ss, TABS.VENDORS)),
      notices_log: stripInternalKeys_(readSheetObjects_(ss, TABS.NOTICES)),
      rental_applications: stripInternalKeys_(readSheetObjects_(ss, TABS.APPLICATIONS)),
      vacate_notices: stripInternalKeys_(readSheetObjects_(ss, TABS.VACATES)),
    });
  }

  return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = getSpreadsheet_();
    const cfg = getConfig_();
    const todayIso = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

    if (body.action === 'logPayment') {
      const sheet = ss.getSheetByName(TABS.LEDGER);
      const entryId = 'LED-' + Date.now();
      const amount = Number(body.amount) || 0;
      const type = body.type || 'Payment';
      const method = body.payment_method || 'Zelle';
      sheet.appendRow([
        entryId,
        body.lease_id,
        body.date || todayIso,
        type,
        amount,
        method,
        body.notes || '',
        '',
      ]);

      // Automatically email receipt to tenant on Payment
      if (type === 'Payment') {
        const leases = readSheetObjects_(ss, TABS.LEASES);
        const lease = leases.find((l) => String(l.lease_id) === String(body.lease_id));
        const ledger = readSheetObjects_(ss, TABS.LEDGER);
        if (lease && lease.tenant_email) {
          const remaining = calculateLeaseBalance_(lease.lease_id, ledger);
          MailApp.sendEmail({
            to: lease.tenant_email,
            subject: 'Payment Receipt (' + formatMoney_(amount) + ') — Keystone PM',
            body:
              'Hi ' + lease.tenant_name + ',\\n\\n' +
              'We received your ' + method + ' payment of ' + formatMoney_(amount) + ' on ' + (body.date || todayIso) + '.\\n' +
              'Updated Balance Due: ' + formatMoney_(remaining) + '\\n\\n' +
              'Thank you!',
          });
        }
      }
      return jsonResponse_({ ok: true, entry_id: entryId });
    }

    if (body.action === 'toggleBlockPayments') {
      const leases = readSheetObjects_(ss, TABS.LEASES);
      const target = leases.find((l) => String(l.lease_id) === String(body.lease_id));
      if (!target) return jsonResponse_({ ok: false, error: 'Lease not found' });
      const colIdx = SCHEMAS.Leases.indexOf('block_online_payments') + 1;
      ss.getSheetByName(TABS.LEASES).getRange(target._rowIndex, colIdx).setValue(Boolean(body.blocked));
      return jsonResponse_({ ok: true, block_online_payments: Boolean(body.blocked) });
    }

    if (body.action === 'sendNotice') {
      const leases = readSheetObjects_(ss, TABS.LEASES);
      const units = readSheetObjects_(ss, TABS.UNITS);
      const ledger = readSheetObjects_(ss, TABS.LEDGER);
      const lease = leases.find((l) => String(l.lease_id) === String(body.lease_id));
      if (!lease) return jsonResponse_({ ok: false, error: 'Lease not found' });
      const unit = units.find((u) => String(u.unit_id) === String(lease.unit_id));
      const balance = calculateLeaseBalance_(lease.lease_id, ledger);
      const res = sendNoticeEmail_(
        body.notice_type || 'Late',
        unit,
        lease,
        balance,
        body.date_sent || todayIso,
        body.delivery_method || 'Email',
      );
      return jsonResponse_({ ok: true, notice: res });
    }

    if (body.action === 'runDailyRentEngine') {
      const report = runDailyRentEngine(body.dateIso || undefined);
      return jsonResponse_({ ok: true, report: report });
    }

    if (body.action === 'updateTicketStatus') {
      if (body.status === 'Dispatched') {
        return jsonResponse_(dispatchTicketById_(ss, body.ticket_id));
      }
      const tickets = readSheetObjects_(ss, TABS.TICKETS);
      const t = tickets.find((item) => String(item.ticket_id) === String(body.ticket_id));
      if (!t) return jsonResponse_({ ok: false, error: 'Ticket not found' });
      const statusCol = SCHEMAS.Maintenance_Tickets.indexOf('status') + 1;
      ss.getSheetByName(TABS.TICKETS).getRange(t._rowIndex, statusCol).setValue(body.status);
      return jsonResponse_({ ok: true });
    }

    if (body.action === 'chatAI') {
      return jsonResponse_(handleOpenRouterTriage_(ss, body));
    }

    if (body.action === 'submitVacate') {
      const vacateId = 'VAC-' + Date.now();
      ss.getSheetByName(TABS.VACATES).appendRow([
        vacateId,
        body.unit_id,
        body.lease_id,
        body.tenant_name,
        body.planned_move_out_date,
        body.forwarding_address,
        body.reason || '',
        new Date().toISOString(),
        false,
      ]);
      if (cfg.OWNER_EMAIL) {
        MailApp.sendEmail({
          to: cfg.OWNER_EMAIL,
          subject: '[Notice to Vacate] ' + body.unit_id + ' — ' + body.tenant_name,
          body: 'Move-out date: ' + body.planned_move_out_date + '\\nForwarding: ' + body.forwarding_address + '\\nReason: ' + (body.reason || 'N/A'),
        });
      }
      return jsonResponse_({ ok: true, vacate_id: vacateId });
    }

    if (body.action === 'submitApplication') {
      const appId = 'APP-' + Date.now();
      let docUrl = '';
      if (body.documentBase64 && body.documentMimeType) {
        docUrl = saveBase64ToDrive_(
          appId + '_' + (body.document_name || 'doc.pdf'),
          body.documentMimeType,
          body.documentBase64,
          cfg.FORMS_FOLDER_ID,
        );
      }
      ss.getSheetByName(TABS.APPLICATIONS).appendRow([
        appId,
        body.unit_id,
        body.applicant_name,
        body.email,
        body.phone,
        Number(body.monthly_income) || 0,
        body.employer || '',
        body.desired_move_in || '',
        body.document_name || '',
        docUrl,
        new Date().toISOString(),
        'Pending Review',
      ]);
      if (cfg.OWNER_EMAIL) {
        MailApp.sendEmail({
          to: cfg.OWNER_EMAIL,
          subject: '[New Rental Application] ' + body.unit_id + ' — ' + body.applicant_name,
          body: 'Income: ' + formatMoney_(body.monthly_income) + '/mo\\nEmployer: ' + body.employer + '\\nDocument: ' + (docUrl || 'None'),
        });
      }
      return jsonResponse_({ ok: true, application_id: appId, document_url: docUrl });
    }

    if (body.action === 'uploadPhoto') {
      const url = saveBase64ToDrive_(
        body.filename || 'photo_' + Date.now() + '.jpg',
        body.mimeType || 'image/jpeg',
        body.base64Data,
        cfg.PHOTOS_FOLDER_ID,
      );
      return jsonResponse_({ ok: true, photo_url: url });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported POST action: ' + body.action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function saveBase64ToDrive_(filename, mimeType, base64Data, folderId) {
  const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
  const blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, filename);
  return folder.createFile(blob).getUrl();
}

function dispatchTicketById_(ss, ticketId) {
  const tickets = readSheetObjects_(ss, TABS.TICKETS);
  const ticket = tickets.find((t) => String(t.ticket_id) === String(ticketId));
  if (!ticket) return { ok: false, message: 'Ticket ' + ticketId + ' not found.' };

  const units = readSheetObjects_(ss, TABS.UNITS);
  const leases = readSheetObjects_(ss, TABS.LEASES);
  const vendors = readSheetObjects_(ss, TABS.VENDORS);

  const unit = units.find((u) => String(u.unit_id) === String(ticket.unit_id)) || {};
  const lease = leases.find((l) => String(l.lease_id) === String(ticket.lease_id)) || {};
  const vendor =
    vendors.find((v) => String(v.name) === String(ticket.assigned_vendor)) ||
    vendors.find((v) => String(v.trade).toLowerCase() === String(ticket.assigned_vendor).toLowerCase()) ||
    vendors[0];

  const statusCol = SCHEMAS.Maintenance_Tickets.indexOf('status') + 1;
  const vendorCol = SCHEMAS.Maintenance_Tickets.indexOf('assigned_vendor') + 1;
  const sheet = ss.getSheetByName(TABS.TICKETS);
  sheet.getRange(ticket._rowIndex, statusCol).setValue('Dispatched');
  if (vendor) sheet.getRange(ticket._rowIndex, vendorCol).setValue(vendor.name);

  if (vendor && vendor.email) {
    MailApp.sendEmail({
      to: vendor.email,
      subject: '[Work Order Dispatched] ' + unit.property_name + ' Unit ' + unit.unit_number + ' — ' + ticket.issue_summary,
      body:
        'Work Order ID: ' + ticket.ticket_id + '\\n' +
        'Property: ' + unit.address + ', Unit ' + unit.unit_number + '\\n' +
        'Resident: ' + lease.tenant_name + ' (' + lease.tenant_phone + ')\\n' +
        'Urgency: ' + ticket.urgency + '\\n' +
        'AI Triage Notes: ' + ticket.ai_triage_notes + '\\n' +
        (ticket.photo_url ? 'Photo: ' + ticket.photo_url + '\\n' : '') +
        'Please coordinate entry directly with the resident.',
    });
  }

  if (lease && lease.tenant_email) {
    MailApp.sendEmail({
      to: lease.tenant_email,
      subject: 'Maintenance Update: Contractor Dispatched (' + ticket.ticket_id + ')',
      body:
        'Hi ' + lease.tenant_name + ',\\n\\n' +
        'Your maintenance request ("' + ticket.issue_summary + '") has been approved and dispatched to ' +
        (vendor ? vendor.name + ' (' + vendor.phone + ')' : 'our service contractor') + '.',
    });
  }

  return {
    ok: true,
    message: 'Ticket ' + ticketId + ' marked Dispatched and emailed to ' + (vendor ? vendor.name : 'vendor') + '.',
  };
}

/* ============================================================================
 * 6. OPENROUTER MULTIMODAL AI MAINTENANCE TRIAGE & OWNER APPROVAL EMAIL
 * ============================================================================ */

function handleOpenRouterTriage_(ss, payload) {
  const cfg = getConfig_();
  let photoUrl = payload.photoUrl || '';
  if (payload.photoBase64 && payload.photoMimeType) {
    photoUrl = saveBase64ToDrive_(
      'issue_' + (payload.unit_id || 'unit') + '_' + Date.now() + '.jpg',
      payload.photoMimeType,
      payload.photoBase64,
      cfg.PHOTOS_FOLDER_ID,
    );
  }

  const contentParts = [{ type: 'text', text: payload.message || '' }];
  if (payload.photoBase64 && payload.photoMimeType) {
    contentParts.push({
      type: 'image_url',
      image_url: { url: 'data:' + payload.photoMimeType + ';base64,' + payload.photoBase64 },
    });
  }

  const systemPrompt = [
    'You are the AI Maintenance & Lease Assistant for a residential landlord.',
    'Unit Shutoff Valve: ' + (payload.shutoff_valve_location || 'See utility closet'),
    'Utilities: ' + (payload.utility_notes || ''),
    'Appliances: ' + (payload.appliance_notes || ''),
    'Lease Summary: ' + (payload.lease_summary_text || ''),
    'Return ONLY a valid JSON object (no markdown fences): { "reply": string, "category": "lease_qa"|"troubleshooting"|"maintenance_ticket"|"emergency", "urgency": "Emergency"|"Normal"|"Low", "shouldCreateTicket": boolean, "issueSummary": string, "triageNotes": string, "recommendedTrade": "Plumbing"|"HVAC"|"Electrical"|"Handyman"|"None", "estimatedCost": number, "emergencyAlertOwner": boolean, "shutoffInstructions": string }.',
  ].join('\\n');

  function callOpenRouter_(useJsonFormat) {
    const reqBody = {
      model: cfg.OPENROUTER_MODEL || 'openrouter/free',
      temperature: 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: contentParts },
      ],
    };
    if (useJsonFormat) reqBody.response_format = { type: 'json_object' };

    return UrlFetchApp.fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      headers: {
        Authorization: 'Bearer ' + cfg.OPENROUTER_API_KEY,
        'HTTP-Referer': cfg.PWA_URL,
        'X-Title': 'Keystone PM PWA',
      },
      payload: JSON.stringify(reqBody),
    });
  }

  let res = callOpenRouter_(true);
  if (res.getResponseCode() === 400) {
    res = callOpenRouter_(false);
  }
  if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
    throw new Error('OpenRouter error (' + res.getResponseCode() + '): ' + res.getContentText());
  }

  const parsed = JSON.parse(res.getContentText());
  const rawContent = String(parsed.choices && parsed.choices[0] && parsed.choices[0].message ? parsed.choices[0].message.content : '').trim();
  const triage = parseTriageJson_(rawContent);
  let createdTicketId = '';

  if (triage.shouldCreateTicket || triage.emergencyAlertOwner) {
    const vendors = readSheetObjects_(ss, TABS.VENDORS);
    const matchedVendor =
      vendors.find((v) => String(v.trade).toLowerCase() === String(triage.recommendedTrade || '').toLowerCase()) ||
      vendors.find((v) => v.trade === 'Handyman') ||
      vendors[0];

    createdTicketId = 'TKT-' + Date.now();
    ss.getSheetByName(TABS.TICKETS).appendRow([
      createdTicketId,
      payload.unit_id,
      payload.lease_id,
      new Date().toISOString(),
      triage.issueSummary || payload.message,
      triage.triageNotes || triage.reply,
      triage.urgency || 'Normal',
      photoUrl,
      triage.emergencyAlertOwner ? 'New' : 'Needs Approval',
      matchedVendor ? matchedVendor.name : triage.recommendedTrade || 'Handyman',
      Number(triage.estimatedCost) || 150,
    ]);

    const webAppUrl = ScriptApp.getService().getUrl();
    const approveLink = webAppUrl
      ? webAppUrl + '?action=approveDispatch&ticket_id=' + encodeURIComponent(createdTicketId) + '&token=' + encodeURIComponent(cfg.APPROVAL_TOKEN)
      : cfg.PWA_URL;

    if (cfg.OWNER_EMAIL) {
      MailApp.sendEmail({
        to: cfg.OWNER_EMAIL,
        subject: (triage.emergencyAlertOwner ? '[EMERGENCY] ' : '[Approval Needed] ') + payload.unit_id + ': ' + (triage.issueSummary || 'Maintenance Request'),
        htmlBody:
          '<div style="font-family:sans-serif;max-width:560px;line-height:1.6;color:#0F172A;">' +
          '<h2 style="color:' + (triage.emergencyAlertOwner ? '#DC2626' : '#0F766E') + ';">' +
          (triage.emergencyAlertOwner ? 'Emergency Maintenance Alert' : 'Maintenance Approval Needed') + '</h2>' +
          '<p><strong>Ticket:</strong> ' + createdTicketId + ' · <strong>Unit:</strong> ' + escapeHtml_(payload.unit_id) + '<br/>' +
          '<strong>Matched Contractor:</strong> ' + escapeHtml_(matchedVendor ? matchedVendor.name : 'Handyman') + ' · <strong>Est. Cost:</strong> ' + formatMoney_(triage.estimatedCost || 150) + '</p>' +
          '<p>' + escapeHtml_(triage.triageNotes || triage.reply) + '</p>' +
          (photoUrl ? '<p><a href="' + photoUrl + '">View Tenant Maintenance Photo in Drive</a></p>' : '') +
          '<p style="margin-top:20px;"><a href="' + approveLink + '" style="display:inline-block;background:#0F766E;color:#FFFFFF;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">Approve &amp; Dispatch Vendor</a></p>' +
          '</div>',
      });
    }
  }

  return { ok: true, model: parsed.model || cfg.OPENROUTER_MODEL, triage: triage, ticket_id: createdTicketId, photo_url: photoUrl };
}

function parseTriageJson_(rawText) {
  let candidate = String(rawText || '').trim();
  const fenceMatch = candidate.match(/\`\`\`(?:json)?\\s*([\\s\\S]*?)\`\`\`/i);
  if (fenceMatch && fenceMatch[1]) {
    candidate = fenceMatch[1].trim();
  } else {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidate = candidate.slice(firstBrace, lastBrace + 1);
    }
  }
  try {
    return JSON.parse(candidate);
  } catch (e) {
    return {
      reply: candidate || 'I received your message. Please share more details if needed.',
      category: 'troubleshooting',
      urgency: 'Low',
      shouldCreateTicket: false,
      issueSummary: '',
      triageNotes: '',
      recommendedTrade: 'None',
      estimatedCost: 0,
      emergencyAlertOwner: false,
    };
  }
}
`;
}
