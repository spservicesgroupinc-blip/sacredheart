import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedDatabase} from '../data/seedDatabase';
import {
  calculateLeaseBalance,
  calculatePortfolioKPIs,
  exportTableToCSV,
  generateAppsScriptCodeGs,
  generateNoticeDocumentContent,
  isValidAppsScriptUrl,
  matchVendorForTrade,
  runDailyRentEngine,
} from './pmEngine';
import {OPENROUTER_FREE_MODEL, parseTriageJsonResponse} from './aiTriageParser';
import {parseLaunchIntent} from './pwaNavigation';

test('calculateLeaseBalance sums charges & late fees minus payments & credits', () => {
  const db = createSeedDatabase();
  // Maya Lin (LSE-101) paid Nov & Dec in full
  assert.equal(calculateLeaseBalance('LSE-101', db.rent_ledger), 0);
  // Marcus Vance (LSE-102) owes Dec rent ($1850) + Late Fee ($75) = $1925
  assert.equal(calculateLeaseBalance('LSE-102', db.rent_ledger), 1925);
  // Devon Brooks (LSE-202) paid $1000 of $1700 = $700 remaining
  assert.equal(calculateLeaseBalance('LSE-202', db.rent_ledger), 700);
});

test('calculatePortfolioKPIs aggregates occupancy, rent roll, collected, and open tickets', () => {
  const db = createSeedDatabase();
  const kpis = calculatePortfolioKPIs(db, '2026-12');
  assert.equal(kpis.totalUnits, 5);
  assert.equal(kpis.occupiedUnits, 4);
  assert.equal(kpis.vacantUnits, 1);
  assert.equal(kpis.occupancyRate, 80);
  assert.equal(kpis.monthlyRentRoll, 7350);
  assert.equal(kpis.rentCollectedThisMonth, 4800);
  assert.equal(kpis.totalOutstanding, 2625);
  assert.equal(kpis.openTicketsCount, 2);
  assert.equal(kpis.delinquentUnitsCount, 2);
});

test('runDailyRentEngine posts monthly charges on 1st and is idempotent if re-run', () => {
  const db = createSeedDatabase();
  // Run for Jan 1, 2027 — all 4 active leases should get a Charge row
  const firstRun = runDailyRentEngine(db, '2027-01-01');
  assert.equal(firstRun.report.chargesCreated, 4);
  assert.equal(calculateLeaseBalance('LSE-101', firstRun.nextDb.rent_ledger), 2150);

  // Re-running same date must NOT duplicate charges
  const secondRun = runDailyRentEngine(firstRun.nextDb, '2027-01-01');
  assert.equal(secondRun.report.chargesCreated, 0);
  assert.equal(calculateLeaseBalance('LSE-101', secondRun.nextDb.rent_ledger), 2150);
});

test('runDailyRentEngine applies late fees & overdue notices past grace period', () => {
  const db = createSeedDatabase();
  // First post Jan 1 charges, then simulate Jan 6 (past 5-day grace period)
  const jan1 = runDailyRentEngine(db, '2027-01-01').nextDb;
  const jan6 = runDailyRentEngine(jan1, '2027-01-06');

  assert.equal(jan6.report.lateFeesApplied, 4);
  assert.equal(jan6.report.lateNoticesQueued, 4);
  // Maya had $2150 charge + $75 late fee = $2225
  assert.equal(calculateLeaseBalance('LSE-101', jan6.nextDb.rent_ledger), 2225);

  // Re-running on Jan 7 should not double-charge late fees in the same month
  const jan7 = runDailyRentEngine(jan6.nextDb, '2027-01-07');
  assert.equal(jan7.report.lateFeesApplied, 0);
});

test('runDailyRentEngine sends reminders five calendar days before rent is due', () => {
  const db = createSeedDatabase();
  const dec27 = runDailyRentEngine(db, '2026-12-27');
  assert.equal(dec27.report.remindersQueued, 4);
});

test('matchVendorForTrade matches exact trade and falls back cleanly', () => {
  const db = createSeedDatabase();
  const plumber = matchVendorForTrade(db.vendors, 'Plumbing');
  assert.equal(plumber?.name, 'River City Plumbing');
  const hvac = matchVendorForTrade(db.vendors, 'HVAC');
  assert.equal(hvac?.name, 'Lone Star Air & Heat');
  assert.equal(matchVendorForTrade(db.vendors, 'None'), null);
});

test('generateNoticeDocumentContent produces accurate Pay or Quit notice with ledger balance', () => {
  const db = createSeedDatabase();
  const unit = db.properties_units[1];
  const lease = db.leases[1];
  const doc = generateNoticeDocumentContent('Pay or Quit', unit, lease, 1925, '2026-12-28');
  assert.equal(doc.title, '3-Day Notice to Pay Rent or Vacate');
  assert.equal(doc.balanceDue, 1925);
  assert.ok(doc.bodyParagraphs.some((p) => p.includes('$1,925.00')));
});

test('exportTableToCSV escapes commas and quotes properly', () => {
  const csv = exportTableToCSV([
    {unit_id: 'UNIT-101', notes: 'Line, with "quotes"'},
  ]);
  assert.equal(csv, 'unit_id,notes\nUNIT-101,"Line, with ""quotes"""');
});

test('isValidAppsScriptUrl enforces HTTPS Google Apps Script host allowlist', () => {
  assert.equal(
    isValidAppsScriptUrl('https://script.google.com/macros/s/AKfycbx123/exec'),
    true,
  );
  assert.equal(isValidAppsScriptUrl('http://localhost:3000/api'), false);
  assert.equal(isValidAppsScriptUrl('https://169.254.169.254/latest'), false);
  assert.equal(isValidAppsScriptUrl('https://evil.example.com/exec'), false);
});

test('generateAppsScriptCodeGs outputs syntactically valid JS defaulting to openrouter/free with no Gemini', () => {
  const script = generateAppsScriptCodeGs({
    ownerEmail: 'owner@example.com',
    pwaUrl: 'https://sacred-heart-demo.example.com',
  });

  // Verify zero syntax errors in generated Apps Script
  assert.doesNotThrow(() => new Function(script));

  // Verify OpenRouter Free Auto default and zero Gemini references
  assert.ok(script.includes("OPENROUTER_MODEL: 'openrouter/free'"));
  assert.equal(script.toLowerCase().includes('gemini'), false);

  // The server is the only scheduler
  assert.ok(script.includes('function setupSacredHeart()'));
  assert.ok(!script.includes("ScriptApp.newTrigger('runDailyRentEngine')"));
  assert.ok(script.includes('PM_EXPORT_KEY'));
  assert.ok(script.includes('seedStarterDataIfEmpty_'));
  assert.ok(script.includes('Sacred Heart Apartments Storage'));

  // Verify automated emailing & PDF attachment workflow
  assert.ok(script.includes('function runDailyRentEngine('));
  assert.ok(script.includes('function createNoticePdf_('));
  assert.ok(script.includes('function sendNoticeEmail_('));
  assert.ok(script.includes('attachments: [pdf.blob]'));
  assert.ok(script.includes('Pay or Quit'));
  assert.ok(script.includes('approveDispatch'));

  // Verify configured options are embedded
  assert.ok(script.includes('owner@example.com'));
  assert.ok(script.includes('https://sacred-heart-demo.example.com'));
});

test('parseTriageJsonResponse handles plain JSON, markdown code fences, and invalid enum clamping', () => {
  assert.equal(OPENROUTER_FREE_MODEL, 'openrouter/free');

  const fenced = 'Here is the result:\n```json\n{"reply":"Shut off the main valve now.","category":"emergency","urgency":"Emergency","shouldCreateTicket":true,"issueSummary":"Active kitchen leak","triageNotes":"Pipe burst under sink","recommendedTrade":"Plumbing","estimatedCost":275,"emergencyAlertOwner":true,"shutoffInstructions":"Under kitchen sink rear left."}\n```';
  const emergency = parseTriageJsonResponse(fenced);
  assert.equal(emergency.category, 'emergency');
  assert.equal(emergency.urgency, 'Emergency');
  assert.equal(emergency.shouldCreateTicket, true);
  assert.equal(emergency.recommendedTrade, 'Plumbing');
  assert.equal(emergency.estimatedCost, 275);
  assert.equal(emergency.shutoffInstructions, 'Under kitchen sink rear left.');

  const clamped = parseTriageJsonResponse('{"reply":"Check GFCI.","category":"unknown","urgency":"SuperHigh","recommendedTrade":"Rocket","estimatedCost":-50}');
  assert.equal(clamped.category, 'troubleshooting');
  assert.equal(clamped.urgency, 'Normal');
  assert.equal(clamped.recommendedTrade, 'None');
  assert.equal(clamped.estimatedCost, 0);

  const plainText = parseTriageJsonResponse('Trash pickup is every Tuesday morning at 7 AM.');
  assert.equal(plainText.reply, 'Trash pickup is every Tuesday morning at 7 AM.');
  assert.equal(plainText.shouldCreateTicket, false);

  assert.throws(() => parseTriageJsonResponse('   '));
});

test('links open the right screen, old links still work, hidden screens do not', () => {
  assert.deepEqual(parseLaunchIntent(''), {ownerTab: 'rent', tenantTab: 'home', recordPayment: false, ticket: ''});
  assert.equal(parseLaunchIntent('?tab=repairs').ownerTab, 'repairs');
  assert.equal(parseLaunchIntent('?tab=automations').ownerTab, 'automations');
  assert.equal(parseLaunchIntent('?tab=automations').tenantTab, 'home');
  assert.equal(parseLaunchIntent('?tab=maintenance').ownerTab, 'repairs');
  assert.equal(parseLaunchIntent('?tab=alerts').tenantTab, 'alerts');
  assert.equal(parseLaunchIntent('?action=log-payment').recordPayment, true);
  assert.equal(parseLaunchIntent('?tab=chat&ticket=TKT-1').tenantTab, 'report');
  assert.equal(parseLaunchIntent('?tab=chat&ticket=TKT-1').ticket, 'TKT-1');
  for (const tab of ['ledger', 'sheets', 'records', 'contractors']) assert.equal(parseLaunchIntent('?tab=' + tab).ownerTab, 'rent');
  assert.equal(parseLaunchIntent('?tab=forms').tenantTab, 'home');
});


test('Sacred Heart download matches the standalone Google Sheets export', () => {
  const script = readFileSync(new URL('../../apps-script/Code.gs', import.meta.url), 'utf8');
  const normalize = (text: string) => text.replaceAll('\r\n', '\n').trim();
  assert.equal(normalize(generateAppsScriptCodeGs()), normalize(script));
});
