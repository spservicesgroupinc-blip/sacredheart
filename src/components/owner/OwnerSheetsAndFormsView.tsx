import React, {useMemo, useState} from 'react';
import {PMDatabase, RentalApplication} from '../../types/pm';
import {exportTableToCSV, generateAppsScriptCodeGs, isValidAppsScriptUrl} from '../../lib/pmEngine';
import {PWAInstallButton} from '../PWAInstallButton';
import {SwipeToConfirm} from '../SwipeToConfirm';
import {buttonClass, inputClass, labelClass, Page, Pick, PickRow} from '../ui/controls';
import {day, dollars} from '../ui/format';

interface OwnerSheetsAndFormsViewProps {
  db: PMDatabase;
  gasUrl: string;
  live: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUpdateApplicationStatus: (appId: string, status: RentalApplication['status']) => void;
  onAcknowledgeVacate: (vacateId: string) => void;
  onResetDatabase?: () => void;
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

const listClass = 'mt-2 divide-y divide-rule';
const emptyClass = 'mt-2 text-label text-subtext';

/** A settings panel: what it is on the left, the controls on the right. */
const Section: React.FC<{title: string; description: string; children: React.ReactNode}> = ({
  title,
  description,
  children,
}) => (
  <section className="panel p-4 md:p-6">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 xl:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="min-w-0">
        <h2 className="text-copy font-semibold text-heading">{title}</h2>
        <p className="mt-1 max-w-[65ch] text-label text-subtext">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  </section>
);

const SubHead: React.FC<{title: string; count: number}> = ({title, count}) => (
  <div className="flex items-baseline justify-between gap-4">
    <h3 className="text-copy font-semibold text-heading">{title}</h3>
    <span className="money text-label text-subtext">{count}</span>
  </div>
);

export const OwnerSheetsAndFormsView: React.FC<OwnerSheetsAndFormsViewProps> = ({
  db,
  gasUrl,
  live,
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
      setShowCodeGs(true);
      return;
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
        headers: {'Content-Type': 'application/json',Authorization:sessionStorage.getItem('pm.session')||''},
        body: JSON.stringify({gasUrl: gasUrl.trim(), method: 'GET'}),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setGasStatus({
          type: 'error',
          msg: data.error || 'Could not verify the Sheet export.',
        });
        return;
      }
      onSyncFromGas(data);
      setGasStatus({
        type: 'ok',
        msg: 'Read-only connection verified. No data replaced.',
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
    <Page title="Records" subtitle="Tenant forms, your data and app setup">
      <div className="space-y-4 pb-8">
      <Section
        title="Tenant forms"
        description="What tenants and applicants have filled in."
      >
        <div className="space-y-8">
          <div>
            <SubHead title="Rental applications" count={db.rental_applications.length} />
            {db.rental_applications.length === 0 ? (
              <p className={emptyClass}>No applications yet.</p>
            ) : (
              <ul className={listClass}>
                {db.rental_applications.map((app) => (
                  <li key={app.application_id} className="py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-label font-semibold text-heading">
                          {app.applicant_name}
                        </p>
                        <p className="text-meta text-body">
                          {app.unit_id},{' '}
                          {app.desired_move_in
                            ? `move-in ${day(app.desired_move_in)}`
                            : 'no move-in date given'}
                        </p>
                        <p className="money text-meta text-subtext">
                          {dollars(app.monthly_income)} a month, {app.employer || 'no employer given'}
                        </p>
                        <p className="text-meta break-words text-subtext">
                          {app.email}, {app.phone || 'no phone given'}
                        </p>
                        <p className="text-meta break-words text-subtext">
                          {app.document_name
                            ? `Named a document: ${app.document_name}. The file itself is not saved.`
                            : 'No document'}
                        </p>
                      </div>
                      <span
                        className={`chip shrink-0 ${
                          app.status === 'Approved' ? 'chip-good' : app.status === 'Pending Review' ? 'chip-part' : ''
                        }`}
                      >
                        {app.status}
                      </span>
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
            <SubHead title="Condition checklists" count={db.move_inspections.length} />
            {db.move_inspections.length === 0 ? (
              <p className={emptyClass}>No room inspections submitted yet.</p>
            ) : (
              <ul className={listClass}>
                {db.move_inspections.map((ins) => {
                  const photoCount = ins.rooms.filter((r) => r.photo_data_url).length;
                  return (
                    <li
                      key={ins.inspection_id}
                      className="flex items-start justify-between gap-4 py-4"
                    >
                      <div className="min-w-0">
                        <p className="text-label font-semibold text-heading">
                          {ins.inspection_type}, {ins.unit_id}
                        </p>
                        <p className="text-meta text-subtext">Signed by {ins.tenant_signature}</p>
                      </div>
                      <p className="money shrink-0 text-right text-meta text-body">
                        {ins.rooms.filter((room) => room.condition !== 'Not checked').length} of{' '}
                        {ins.rooms.length} rooms checked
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
            <SubHead title="Notices to vacate" count={db.vacate_notices.length} />
            {db.vacate_notices.length === 0 ? (
              <p className={emptyClass}>No move-out notices logged.</p>
            ) : (
              <ul className={listClass}>
                {db.vacate_notices.map((vn) => (
                  <li
                    key={vn.vacate_id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div className="min-w-0">
                      <p className="text-label font-semibold text-heading">
                        {vn.tenant_name}, {vn.unit_id}
                      </p>
                      <p className="text-meta text-body">
                        Move-out: {day(vn.planned_move_out_date)}
                      </p>
                      <p className="text-meta text-subtext">{vn.reason || 'No reason given'}</p>
                    </div>
                    {vn.acknowledged ? (
                      <span className="chip shrink-0">Acknowledged</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAcknowledgeVacate(vn.vacate_id)}
                        className={buttonClass('secondary')}
                      >
                        Acknowledge
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Section>

      <section className="panel p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-copy font-semibold text-heading">Your data</h2>
            <p className="mt-1 text-label text-subtext">
              These tables match the 6 main tabs in your Google Sheet.
            </p>
          </div>
          <button type="button" onClick={handleDownloadCsv} className={buttonClass('secondary')}>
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
          className="mt-4 overflow-x-auto rounded-card"
        >
          <table className="w-full border-collapse text-left text-meta">
            <thead>
              <tr>
                {columns.slice(0, 7).map((col, i) => (
                  <th
                    key={col}
                    scope="col"
                    className={`border-b border-rule py-2 pr-6 font-medium whitespace-nowrap text-subtext ${
                      i === 0 ? 'sticky left-0 bg-surface' : ''
                    }`}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {activeRows.map((row, idx) => (
                <tr key={idx}>
                  {columns.slice(0, 7).map((col, i) => {
                    const val = row[col];
                    return (
                      <td
                        key={col}
                        className={`max-w-56 truncate py-2.5 pr-6 text-body ${
                          i === 0 ? 'sticky left-0 bg-surface' : ''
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
        title="Google Sheet"
        description="Legacy export only. Keep the old rent trigger off. The server manages rent and notices."
      >
        <ol className="space-y-8">
          <li>
            <h3 className="text-copy">1. Paste into Google Sheets</h3>
            <p className="mt-1 max-w-[65ch] text-label text-subtext">
              Back up your sheet first. Open Extensions, then Apps Script. Paste the code into
              Code.gs and save it. The app server handles payments, emails and requests.
            </p>
            <details className="mt-4 space-y-4">
              <summary className="text-label underline underline-offset-4">Legacy script options</summary>
              <p className="text-meta text-subtext">These fields do not change the app server settings.</p>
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
            </details>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={handleCopyCodeGs} className={buttonClass('secondary')}>
                {copiedCode ? 'Copied Code.gs' : 'Copy Code.gs'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCodeGs}
                className={buttonClass('secondary')}
              >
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
            <h3 className="text-copy">2. Set up an empty demo sheet only</h3>
            <p className="mt-1 max-w-[65ch] text-label text-subtext">
              Skip this step for an existing portfolio. On a blank sheet, running setupSacredHeart
              creates the tables, adds sample records and removes the legacy daily rent trigger.
            </p>
          </li>

          <li>
            <h3 className="text-copy">3. Configure the read-only export</h3>
            <p className="mt-1 max-w-[65ch] text-label text-subtext">
              Set the same private PM_EXPORT_KEY of at least 32 characters in Script Properties
              and the server environment. The Sacred Heart deployment is already selected.
              This check verifies the connection without importing records.
            </p>
            <form onSubmit={handleTestGasConnection} className="mt-4">
              <label htmlFor="gas-url-input" className={labelClass}>
                Deployed Apps Script URL
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="gas-url-input"
                  type="url"
                  placeholder="https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
                  value={gasUrl}
                  readOnly
                  onFocus={(event) => event.currentTarget.select()}
                  className={inputClass(gasStatus.type === 'error')}
                />
                <button
                  type="submit"
                  disabled={!live || gasStatus.type === 'loading'}
                  className={buttonClass('secondary', 'shrink-0')}
                >
                  {gasStatus.type === 'loading' ? 'Checking…' : 'Check connection'}
                </button>
              </div>
              {!live && <p className="mt-2 text-meta text-subtext">Connection checks are available in managed mode.</p>}
              {!isLegalNote && statusNote}
            </form>
          </li>
        </ol>
      </Section>

      <Section title="This device" description="These apply to this device only.">
        <div className="divide-y divide-rule">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <p className="text-label font-medium text-heading">
              {darkMode ? 'Dark appearance' : 'Light appearance'}
            </p>
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className={buttonClass('secondary')}
            >
              {darkMode ? 'Use light' : 'Use dark'}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <div className="min-w-0">
              <p className="text-label font-medium text-heading">Install the app</p>
              <p className="text-meta text-subtext">Opens full screen and works offline</p>
            </div>
            <PWAInstallButton compact />
          </div>
        </div>
      </Section>

      {onResetDatabase && (
        <Section
          title="Start over"
          description="Restores the default 5-unit Maple Court & Oakridge portfolio and clears locally logged entries."
        >
          <SwipeToConfirm
            label="Swipe to reset demo data"
            confirmedLabel="Demo data restored"
            variant="destructive"
            onConfirm={onResetDatabase}
          />
        </Section>
      )}
      </div>

      <div className="border-t border-rule py-4">
        <div className="flex flex-wrap gap-x-6 text-label">
          <a
            href="#privacy"
            onClick={(e) => {
              e.preventDefault();
              setGasStatus({
                type: 'ok',
                msg: 'Privacy: The server stores portfolio records. Email and payment providers receive data when configured.',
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
