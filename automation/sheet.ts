// Only server configuration selects the deployment that receives the export key.
const defaultDeployment = 'https://script.google.com/macros/s/AKfycbx3XfS1cTDuO7rL_jIjQHA4aCce6WKYAfca8YiSY6e8iGbsV8YJh3tIiImXd6mf-D6shg/exec';

export function sheetUrl(env: NodeJS.ProcessEnv = process.env) {
  const url = env.PM_SHEET_URL?.trim() || env.GAS_WEB_APP_URL?.trim() || defaultDeployment;
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
    throw new Error('PM_SHEET_URL must be a deployed Google Apps Script /exec URL.');
  }
  return url;
}

export async function readSheetExport(url: string, key: string) {
  if (key.length < 32) throw new Error('Missing or incomplete PM_EXPORT_KEY.');
  const response = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'text/plain;charset=utf-8'},
    body: JSON.stringify({action: 'getDashboard', key}),
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok || !data?.ok || !Array.isArray(data.leases) || !Array.isArray(data.rent_ledger)) {
    throw new Error('Check the deployed export and matching PM_EXPORT_KEY.');
  }
  return data;
}
