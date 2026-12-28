import React, {useMemo, useState} from 'react';
import {
  Check,
  Copy,
  Download,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import {PMDatabase, RentalApplication} from '../../types/pm';
import {exportTableToCSV, generateAppsScriptCodeGs, isValidAppsScriptUrl} from '../../lib/pmEngine';
import {PWAInstallButton} from '../PWAInstallButton';
import {SwipeToConfirm} from '../SwipeToConfirm';
import {Badge, buttonClass, inputClass, labelClass, Page, Pick, PickRow} from '../ui/controls';
import {day, dollars} from '../ui/format';

interface OwnerSheetsAndFormsViewProps {
  db: PMDatabase;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUpdateApplicationStatus: (appId: string, status: RentalApplication['status']) => void;
  onAcknowledgeVacate: (vacateId: string) => void;
  onResetDatabase: () => void;
  onSyncFromGas: (remoteDb: Partial<PMDatabase>) => void;
}

type SheetTabKey =
  | 'properties_units'
  | 'leases'
  | 'rent_ledger'
  | 'maintenance_tickets'
  | 'vendors'
  | 'notices_log';

const SHEET_TABS: {key: SheetTabKey; label: string}[] = [
  {key: 'properties_units', label: 'Properties_Units'},
  {key: 'leases', label: 'Leases'},
  {key: 'rent_ledger', label: 'Rent_Ledger'},
  {key: 'maintenance_tickets', label: 'Maintenance_Tickets'},
  {key: 'vendors', label: 'Vendors'},
  {key: 'notices_log', label: 'Notices_Log'},
];

const listClass = 'mt-2 border-t border-hairline';
const emptyClass = 'mt-2 border-t border-hairline py-4 text-label text-subtext';

/** A settings row: what it is on the left, the controls on the right. */
const Section: React.FC<{title: string; description: string; children: React.ReactNode}> = ({
  title,
  description,
  children,
}) => (
  <section className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 border-t border-hairline py-8 xl:grid-cols-[16rem_minmax(0,1fr)]">
    <div className="min-w-0">
      <h2 className="text-section">{title}</h2>
      <p className="mt-1 max-w-[65ch] text-label text-subtext">{description}</p>
    </div>
    <div className="min-w-0">{children}</div>
  </section>
);

const SubHead: React.FC<{title: string; count: number}> = ({title, count}) => (
  <div className="flex items-baseline justify-between gap-4">
    <h3 className="text-copy">{title}</h3>
    <span className="money text-label text-subtext">{count}</span>
  </div>
);

export const OwnerSheetsAndFormsView: React.FC<OwnerSheetsAndFormsViewProps> = ({
  db,
  darkMode,
  onToggleDarkMode,
  onUpdateApplicationStatus,
  onAcknowledgeVacate,
  onResetDatabase,
  onSyncFromGas,
}) => {
  const [activeSheet, setActiveSheet] = useState<SheetTabKey>('properties_units');
  const [openRouterModel, setOpenRouterModel] = useState('openrouter/free');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [pwaUrl, setPwaUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : '',
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [downloadedCode, setDownloadedCode] = useState(false);
  const [showCodeGs, setShowCodeGs] = useState(false);
  const [gasUrl, setGasUrl] = useState('');
  const [gasStatus, setGasStatus] = useState<{type: 'idle' | 'loading' | 'ok' | 'error'; msg: string}>({
    type: 'idle',
    msg: '',
  });

  const codeGsText = useMemo(
    () =>
      generateAppsScriptCodeGs({
        openRouterModel,
        ownerEmail: ownerEmail.trim(),
        pwaUrl: pwaUrl.trim(),
      }),
    [openRouterModel, ownerEmail, pwaUrl],
  );

  const activeRows = db[activeSheet] as unknown as Record<string, unknown>[];
  const columns = activeRows.length > 0 ? Object.keys(activeRows[0]) : [];

  const handleDownloadCsv = () => {
    const csv = exportTableToCSV(activeRows);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PM_Database_${activeSheet}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyCodeGs = async () => {
    try {
      await navigator.clipboard.writeText(codeGsText);
    } catch {
      // ignore clipboard fallback
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleDownloadCodeGs = () => {
    const blob = new Blob([codeGsText], {type: 'text/plain;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Code.gs';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloadedCode(true);
    window.setTimeout(() => setDownloadedCode(false), 1800);
  };

  const handleTestGasConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAppsScriptUrl(gasUrl)) {
      setGasStatus({
        type: 'error',
        msg: 'Enter a valid HTTPS Google Apps Script Web App URL (https://script.google.com/macros/s/…/exec).',
      });
      return;
    }

    setGasStatus({type: 'loading', msg: 'Fetching PM_Database from Apps Script…'});
    try {
      const res = await fetch('/api/gas/proxy', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({gasUrl: gasUrl.trim(), method: 'GET'}),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setGasStatus({
          type: 'error',
          msg: data.error || 'Could not sync with Apps Script endpoint.',
        });
        return;
      }
      onSyncFromGas(data);
      setGasStatus({
        type: 'ok',
        msg: 'Synced live tables from your Google Sheet PM_Database.',
      });
    } catch {
      setGasStatus({
        type: 'error',
        msg: 'Network error while reaching Apps Script endpoint.',
      });
    }
  };

  // Privacy and terms share the sync status message, so show each beside the control that set it.
  const isLegalNote = /^(Privacy|Terms):/.test(gasStatus.msg);
  const statusNote = gasStatus.msg && (
    <p
      role={gasStatus.type === 'error' ? 'alert' : 'status'}
      className={`mt-2 text-meta font-medium ${
        gasStatus.type === 'error'
          ? 'text-danger'
          : gasStatus.type === 'ok' && !isLegalNote
            ? 'text-success'
            : 'text-body'
      }`}
    >
      {gasStatus.msg}
    </p>
  );

  return (
    <Page title="Forms, Sheets & Settings" subtitle="Tenant submissions, your data and app setup">
      <Section
        title="Self-Service Form Submissions"
        description="What tenants and applicants have filled in."
      >
        <div className="space-y-8">
          <div>
            <SubHead title="Rental Applications" count={db.rental_applications.length} />
            {db.rental_applications.length === 0 ? (
              <p className={emptyClass}>No applications yet.</p>
            ) : (
              <ul className={listClass}>
                {db.rental_applications.map((app) => (
                  <li key={app.application_id} className="border-b border-hairline py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-label font-semibold text-heading">
                          {app.applicant_name}
                        </p>
                        <p className="text-meta text-body">
                          {app.unit_id}, move-in {day(app.desired_move_in)}
                        </p>
                        <p className="money text-meta text-subtext">
                          {dollars(app.monthly_income)} a month, {app.employer}
                        </p>
                      </div>
                      <Badge
                        tone={
                          app.status === 'Approved'
                            ? 'success'
                            : app.status === 'Declined'
                              ? 'neutral'
                              : 'warning'
                        }
                      >
                        {app.status}
                      </Badge>
                    </div>
                    {app.status === 'Pending Review' && (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateApplicationStatus(app.application_id, 'Approved')}
                          className={buttonClass('primary')}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateApplicationStatus(app.application_id, 'Declined')}
                          className={buttonClass('secondary')}
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <SubHead title="Condition Checklists" count={db.move_inspections.length} />
            {db.move_inspections.length === 0 ? (
              <p className={emptyClass}>No room inspections submitted yet.</p>
            ) : (
              <ul className={listClass}>
                {db.move_inspections.map((ins) => {
                  const photoCount = ins.rooms.filter((r) => r.photo_data_url).length;
                  return (
                    <li
                      key={ins.inspection_id}
                      className="flex items-start justify-between gap-4 border-b border-hairline py-4"
                    >
                      <div className="min-w-0">
                        <p className="text-label font-semibold text-heading">
                          {ins.inspection_type}, {ins.unit_id}
                        </p>
                        <p className="text-meta text-subtext">Signed by {ins.tenant_signature}</p>
                      </div>
                      <p className="money shrink-0 text-right text-meta text-body">
                        {ins.rooms.length} rooms
                        <br />
                        {photoCount} photo{photoCount === 1 ? '' : 's'}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div>
            <SubHead title="Notices to Vacate" count={db.vacate_notices.length} />
            {db.vacate_notices.length === 0 ? (
              <p className={emptyClass}>No move-out notices logged.</p>
            ) : (
              <ul className={listClass}>
                {db.vacate_notices.map((vn) => (
                  <li
                    key={vn.vacate_id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline py-4"
                  >
                    <div className="min-w-0">
                      <p className="text-label font-semibold text-heading">
                        {vn.tenant_name}, {vn.unit_id}
                      </p>
                      <p className="text-meta text-body">
                        Move-out: {day(vn.planned_move_out_date)}
                      </p>
                      <p className="text-meta text-subtext">{vn.reason}</p>
                    </div>
                    {vn.acknowledged ? (
                      <Badge tone="success">Acknowledged</Badge>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAcknowledgeVacate(vn.vacate_id)}
                        className={buttonClass('secondary')}
                      >
                        Acknowledge Notice
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Section>

      <section className="border-t border-hairline py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-section">PM_Database Spreadsheet Inspector</h2>
            <p className="mt-1 text-label text-subtext">
              These tables match the 6 main tabs in your Google Sheet.
            </p>
          </div>
          <button type="button" onClick={handleDownloadCsv} className={buttonClass('secondary')}>
            <Download className="size-5" aria-hidden="true" />
            Export CSV
          </button>
        </div>

        <div className="mt-4">
          <PickRow label="Choose a table">
            {SHEET_TABS.map((tab) => (
              <Pick
                key={tab.key}
                active={activeSheet === tab.key}
                onClick={() => setActiveSheet(tab.key)}
              >
                {tab.label} ({(db[tab.key] as unknown[]).length})
              </Pick>
            ))}
          </PickRow>
        </div>

        <div
          role="region"
          aria-label="Table contents"
          tabIndex={0}
          className="mt-3 overflow-x-auto border-y border-hairline"
        >
          <table className="w-full border-collapse text-left font-code text-meta">
            <thead>
              <tr>
                {columns.slice(0, 7).map((col, i) => (
                  <th
                    key={col}
                    scope="col"
                    className={`border-b border-hairline py-3 pr-6 font-medium whitespace-nowrap text-heading ${
                      i === 0 ? 'sticky left-0 bg-canvas' : ''
                    }`}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {activeRows.map((row, idx) => (
                <tr key={idx}>
                  {columns.slice(0, 7).map((col, i) => {
                    const val = row[col];
                    return (
                      <td
                        key={col}
                        className={`max-w-56 truncate py-3 pr-6 text-body ${
                          i === 0 ? 'sticky left-0 bg-canvas' : ''
                        }`}
                        title={String(val ?? '')}
                      >
                        {typeof val === 'boolean' ? (val ? 'TRUE' : 'FALSE') : String(val ?? '')}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Section
        title="Google Apps Script + Automated Email Engine"
        description="Connects the app to your own Google Sheet, with daily rent and late-notice emails at 8:00 AM."
      >
        <ol className="space-y-8">
          <li>
            <h3 className="text-copy">1. Paste into Google Sheets</h3>
            <p className="mt-1 max-w-[65ch] text-label text-subtext">
              Fill these in first, because they are written into the script. Then create a blank
              Sheet named <span className="font-code text-body">PM_Database</span>, open Extensions,
              then Apps Script, paste <span className="font-code text-body">Code.gs</span>, and
              Save.
            </p>
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="gas-owner-email" className={labelClass}>
                  Owner Email (for digests &amp; approvals)
                </label>
                <input
                  id="gas-owner-email"
                  type="email"
                  autoComplete="email"
                  placeholder="Your Google account if blank"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  className={inputClass()}
                />
              </div>
              <div>
                <label htmlFor="gas-pwa-url" className={labelClass}>
                  PWA Portal URL (for tenant links in emails)
                </label>
                <input
                  id="gas-pwa-url"
                  type="url"
                  placeholder="https://your-pwa-domain.com"
                  value={pwaUrl}
                  onChange={(e) => setPwaUrl(e.target.value)}
                  className={inputClass()}
                />
              </div>
              <div>
                <label htmlFor="openrouter-model-select" className={labelClass}>
                  OpenRouter AI Model
                </label>
                <select
                  id="openrouter-model-select"
                  value={openRouterModel}
                  onChange={(e) => setOpenRouterModel(e.target.value)}
                  className={inputClass()}
                >
                  <option value="openrouter/free">openrouter/free (Free Auto, $0)</option>
                  <option value="openrouter/auto">openrouter/auto (Paid Auto Router)</option>
                  <option value="openai/gpt-4o-mini">openai/gpt-4o-mini</option>
                  <option value="anthropic/claude-3.5-haiku">anthropic/claude-3.5-haiku</option>
                </select>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={handleCopyCodeGs} className={buttonClass('secondary')}>
                {copiedCode ? (
                  <Check className="size-5" aria-hidden="true" />
                ) : (
                  <Copy className="size-5" aria-hidden="true" />
                )}
                {copiedCode ? 'Copied Code.gs' : 'Copy Code.gs'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCodeGs}
                className={buttonClass('secondary')}
              >
                {downloadedCode ? (
                  <Check className="size-5" aria-hidden="true" />
                ) : (
                  <Download className="size-5" aria-hidden="true" />
                )}
                {downloadedCode ? 'Downloaded' : 'Download Code.gs'}
              </button>
              <button
                type="button"
                onClick={() => setShowCodeGs((prev) => !prev)}
                aria-expanded={showCodeGs}
                className={buttonClass('ghost')}
              >
                {showCodeGs ? 'Hide Code.gs' : 'View Code.gs'}
              </button>
            </div>
            {showCodeGs && (
              <div className="mt-4">
                <p className="mb-2 text-meta text-subtext">
                  The complete script, {codeGsText.split('\n').length} lines
                </p>
                <pre
                  tabIndex={0}
                  aria-label="Code.gs"
                  className="max-h-96 overflow-auto rounded-control bg-ink p-4 font-code text-meta text-on-ink"
                >
                  <code>{codeGsText}</code>
                </pre>
              </div>
            )}
          </li>

          <li>
            <h3 className="text-copy">2. Run setupKeystonePM() once</h3>
            <p className="mt-1 max-w-[65ch] text-label text-subtext">
              Select <span className="font-code text-body">setupKeystonePM</span> and click Run. It
              builds all 9 tabs, Drive folders, starter rows, and the daily 8:00 AM email trigger.
            </p>
          </li>

          <li>
            <h3 className="text-copy">3. Add OpenRouter Key &amp; Deploy</h3>
            <p className="mt-1 max-w-[65ch] text-label text-subtext">
              Set <span className="font-code break-words text-body">OPENROUTER_API_KEY</span> in
              Script Properties, choose Deploy, then Web App, and paste the URL here.
            </p>
            <form onSubmit={handleTestGasConnection} className="mt-4">
              <label htmlFor="gas-url-input" className={labelClass}>
                Optional: Connect Live Apps Script Web App URL
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="gas-url-input"
                  type="url"
                  placeholder="https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
                  value={gasUrl}
                  onChange={(e) => setGasUrl(e.target.value)}
                  className={inputClass(gasStatus.type === 'error')}
                />
                <button
                  type="submit"
                  disabled={gasStatus.type === 'loading'}
                  className={buttonClass('secondary', 'shrink-0')}
                >
                  <RefreshCw
                    className={`size-5 ${gasStatus.type === 'loading' ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Sync Google Sheet
                </button>
              </div>
              {!isLegalNote && statusNote}
            </form>
          </li>
        </ol>
      </Section>

      <Section title="App Appearance & PWA Install" description="These apply to this device only.">
        <div className="divide-y divide-hairline">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <p className="text-label font-medium text-heading">
              {darkMode ? 'Dark Mode' : 'Light Mode'}
            </p>
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className={buttonClass('secondary')}
            >
              {darkMode ? (
                <Sun className="size-5" aria-hidden="true" />
              ) : (
                <Moon className="size-5" aria-hidden="true" />
              )}
              {darkMode ? 'Light' : 'Dark'}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <div className="min-w-0">
              <p className="text-label font-medium text-heading">Home Screen Installation</p>
              <p className="text-meta text-subtext">Opens full screen and works offline</p>
            </div>
            <PWAInstallButton compact />
          </div>
        </div>
      </Section>

      <Section
        title="Reset Demo Database"
        description="Restores the default 5-unit Maple Court & Oakridge portfolio and clears locally logged entries."
      >
        <SwipeToConfirm
          label="Swipe to Reset Local Data"
          confirmedLabel="Demo Data Restored"
          variant="destructive"
          onConfirm={onResetDatabase}
        />
      </Section>

      <div className="border-t border-hairline py-4">
        <div className="flex flex-wrap gap-x-6 text-label">
          <a
            href="#privacy"
            onClick={(e) => {
              e.preventDefault();
              setGasStatus({
                type: 'ok',
                msg: 'Privacy: All property data stays in your browser or your own Google Sheet.',
              });
            }}
            className="inline-flex min-h-11 items-center text-accent underline underline-offset-4"
          >
            Privacy Policy
          </a>
          <a
            href="#terms"
            onClick={(e) => {
              e.preventDefault();
              setGasStatus({
                type: 'ok',
                msg: 'Terms: Self-hosted open MVP template for independent residential landlords.',
              });
            }}
            className="inline-flex min-h-11 items-center text-accent underline underline-offset-4"
          >
            Terms of Use
          </a>
        </div>
        {isLegalNote && statusNote}
      </div>
    </Page>
  );
};
