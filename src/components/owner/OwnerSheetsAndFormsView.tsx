import React, {useMemo, useState} from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import {PMDatabase, RentalApplication} from '../../types/pm';
import {exportTableToCSV, generateAppsScriptCodeGs, isValidAppsScriptUrl} from '../../lib/pmEngine';
import {PWAInstallButton} from '../PWAInstallButton';
import {SwipeToConfirm} from '../SwipeToConfirm';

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
        msg: 'Enter a valid HTTPS Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).',
      });
      return;
    }

    setGasStatus({type: 'loading', msg: 'Fetching PM_Database from Apps Script...'});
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

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Zero-Lock-In Data Ownership · Tenant Submissions · Apps Script Bridge
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Forms, Sheets & Settings
        </h1>
      </div>

      {/* Incoming Tenant Form Submissions */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
          Self-Service Form Submissions
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Rental Applications */}
          <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rental Applications
              </h3>
              <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                {db.rental_applications.length}
              </span>
            </div>
            {db.rental_applications.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No applications yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.rental_applications.map((app) => (
                  <li key={app.application_id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {app.applicant_name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {app.unit_id} · Move-in {app.desired_move_in}
                        </p>
                        <p className="text-xs font-mono-num text-slate-600 dark:text-slate-300 mt-0.5">
                          ${app.monthly_income.toLocaleString()}/mo · {app.employer}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
                        {app.status}
                      </span>
                    </div>
                    {app.status === 'Pending Review' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onUpdateApplicationStatus(app.application_id, 'Approved')}
                          className="min-h-[38px] px-3 rounded-[8px] bg-[#0F766E] text-white dark:bg-[#14B8A6] dark:text-slate-950 text-xs font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateApplicationStatus(app.application_id, 'Declined')}
                          className="min-h-[38px] px-3 rounded-[8px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-red-600 dark:text-red-400"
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

          {/* Move-In / Move-Out Checklists */}
          <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Condition Checklists
              </h3>
              <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                {db.move_inspections.length}
              </span>
            </div>
            {db.move_inspections.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No room inspections submitted yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.move_inspections.map((ins) => {
                  const photoCount = ins.rooms.filter((r) => r.photo_data_url).length;
                  return (
                    <li key={ins.inspection_id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ins.inspection_type} · {ins.unit_id}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Signed by {ins.tenant_signature} · {ins.rooms.length} rooms · {photoCount}{' '}
                        photo{photoCount === 1 ? '' : 's'}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Notices to Vacate */}
          <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Notices to Vacate
              </h3>
              <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                {db.vacate_notices.length}
              </span>
            </div>
            {db.vacate_notices.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No move-out notices logged.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.vacate_notices.map((vn) => (
                  <li key={vn.vacate_id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {vn.tenant_name} · {vn.unit_id}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Move-out: {vn.planned_move_out_date}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {vn.reason}
                      </p>
                    </div>
                    {vn.acknowledged ? (
                      <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        Acknowledged
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAcknowledgeVacate(vn.vacate_id)}
                        className="min-h-[38px] px-3 rounded-[8px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold"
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
      </section>

      {/* Live PM_Database Google Sheet Inspector & CSV Export */}
      <section className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-[#2B3952] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                PM_Database Spreadsheet Inspector
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                100% owner-controlled schema matching your 6 Google Sheets tabs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 self-start sm:self-auto active:scale-[0.97] spring-transition"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 dark:border-[#2B3952] flex items-center gap-1 overflow-x-auto">
          {SHEET_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveSheet(tab.key)}
              className={`min-h-[42px] px-3 text-xs font-medium whitespace-nowrap border-b-2 spring-transition ${
                activeSheet === tab.key
                  ? 'border-[#0F766E] dark:border-[#2DD4BF] text-[#0F766E] dark:text-[#2DD4BF]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label} ({(db[tab.key] as unknown[]).length})
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] text-slate-500 dark:text-slate-400">
                {columns.slice(0, 7).map((col) => (
                  <th key={col} className="py-2.5 px-4 font-mono-num font-medium whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-[#151E31]/50">
                  {columns.slice(0, 7).map((col) => {
                    const val = row[col];
                    return (
                      <td
                        key={col}
                        className="py-2.5 px-4 text-slate-700 dark:text-slate-300 max-w-[220px] truncate font-mono-num"
                        title={String(val ?? '')}
                      >
                        {typeof val === 'boolean' ? (val ? 'TRUE' : 'FALSE') : String(val ?? '—')}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Google Apps Script + OpenRouter Backend Deployment Kit */}
      <section className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Code2 className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Google Apps Script + Automated Email Engine
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                One-click setupKeystonePM() builds all 9 tabs, Drive PDF folders, and daily 8:00 AM rent &amp; late-notice emails ($0/mo)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCodeGs((prev) => !prev)}
              aria-expanded={showCodeGs}
              className="min-h-[44px] px-3.5 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap active:scale-[0.97] spring-transition"
            >
              {showCodeGs ? 'Hide Code.gs' : 'View Code.gs'}
            </button>
            <button
              type="button"
              onClick={handleDownloadCodeGs}
              className="min-h-[44px] px-3.5 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.97] spring-transition"
            >
              {downloadedCode ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Download className="w-4 h-4" />}
              <span>{downloadedCode ? 'Downloaded' : 'Download Code.gs'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyCodeGs}
              className="min-h-[44px] px-3.5 rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.97] spring-transition"
            >
              {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Copied Code.gs' : 'Copy Code.gs'}</span>
            </button>
          </div>
        </div>

        {/* 3-Step Turnkey Launch Checklist */}
        <ol className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <li className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              1. Paste into Google Sheets
            </p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Create a blank Sheet named <span className="font-mono-num">PM_Database</span>, open{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">Extensions → Apps Script</span>, paste{' '}
              <span className="font-mono-num">Code.gs</span>, and Save.
            </p>
          </li>
          <li className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              2. Run setupKeystonePM() once
            </p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Select <span className="font-mono-num">setupKeystonePM</span> and click Run. It builds all 9 tabs, Drive folders, starter rows, and the daily{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">8:00 AM</span> email trigger.
            </p>
          </li>
          <li className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              3. Add OpenRouter Key &amp; Deploy
            </p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Set <span className="font-mono-num">OPENROUTER_API_KEY</span> in Script Properties, then click{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">Deploy → Web App</span> and paste the URL below.
            </p>
          </li>
        </ol>

        {/* Code.gs Script Configuration Inputs */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="gas-owner-email"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Owner Email (for digests &amp; approvals)
            </label>
            <input
              id="gas-owner-email"
              type="email"
              placeholder="Auto-detects your Google account if blank"
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gas-pwa-url"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              PWA Portal URL (for tenant links in emails)
            </label>
            <input
              id="gas-pwa-url"
              type="url"
              placeholder="https://your-pwa-domain.com"
              value={pwaUrl}
              onChange={(e) => setPwaUrl(e.target.value)}
              className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 font-mono-num text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="openrouter-model-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              OpenRouter AI Model
            </label>
            <select
              id="openrouter-model-select"
              value={openRouterModel}
              onChange={(e) => setOpenRouterModel(e.target.value)}
              className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 font-mono-num text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="openrouter/free">openrouter/free (Free Auto — $0)</option>
              <option value="openrouter/auto">openrouter/auto (Paid Auto Router)</option>
              <option value="openai/gpt-4o-mini">openai/gpt-4o-mini</option>
              <option value="anthropic/claude-3.5-haiku">anthropic/claude-3.5-haiku</option>
            </select>
          </div>
        </div>

        <form onSubmit={handleTestGasConnection} className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <label
            htmlFor="gas-url-input"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Optional: Connect Live Apps Script Web App URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="gas-url-input"
              type="url"
              placeholder="https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
              value={gasUrl}
              onChange={(e) => setGasUrl(e.target.value)}
              className="flex-1 min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 font-mono-num text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={gasStatus.type === 'loading'}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:text-slate-950 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60 active:scale-[0.97] spring-transition"
            >
              <RefreshCw className={`w-4 h-4 ${gasStatus.type === 'loading' ? 'animate-spin' : ''}`} />
              <span>Sync Google Sheet</span>
            </button>
          </div>
          {gasStatus.msg && (
            <p
              role={gasStatus.type === 'error' ? 'alert' : 'status'}
              className={`text-xs font-medium ${
                gasStatus.type === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : gasStatus.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500'
              }`}
            >
              {gasStatus.msg}
            </p>
          )}
        </form>

        {showCodeGs && (
          <div className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-[#2B3952]">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Complete turnkey Code.gs (includes setupKeystonePM, automated PDF notices, and daily trigger)</span>
              <span className="font-mono-num">{codeGsText.split('\n').length} lines</span>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono-num overflow-x-auto max-h-96 leading-relaxed">
              <code>{codeGsText}</code>
            </pre>
          </div>
        )}
      </section>

      {/* App Preferences, PWA Install & Safe Data Reset */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            App Appearance & PWA Install
          </h2>
          <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {darkMode ? 'Dark Mode' : 'Light Mode'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                High-contrast surfaces calibrated for mobile glare
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 active:scale-[0.97] spring-transition"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Home Screen Installation
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Offline-ready standalone mobile app shell
              </p>
            </div>
            <PWAInstallButton compact />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-red-700 dark:text-red-400">
              Reset Demo Database
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Restores the default 5-unit Maple Court & Oakridge portfolio and clears locally logged
              entries.
            </p>
          </div>
          <SwipeToConfirm
            label="Swipe to Reset Local Data"
            confirmedLabel="Demo Data Restored"
            variant="destructive"
            onConfirm={onResetDatabase}
          />
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <a
              href="#privacy"
              onClick={(e) => {
                e.preventDefault();
                setGasStatus({
                  type: 'ok',
                  msg: 'Privacy: All property data stays in your browser or your own Google Sheet.',
                });
              }}
              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200"
            >
              Privacy Policy <ExternalLink className="w-3 h-3" />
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
              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200"
            >
              Terms of Use <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
