import 'dotenv/config';
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {isValidAppsScriptUrl} from '../src/lib/pmEngine.ts';
import {requireThat} from './engine.ts';

const {PM_SHEET_URL: url, PM_EXPORT_KEY: key, PM_IMPORT_FILE: file} = process.env;
requireThat(
  url &&
    isValidAppsScriptUrl(url) &&
    key &&
    key.length >= 32 &&
    file &&
    path.isAbsolute(file) &&
    !path.resolve(file).startsWith(process.cwd()),
  'Set the Sheet URL, export key and a private absolute file path',
);
const response = await fetch(url, {
  method: 'POST',
  body: JSON.stringify({action: 'getDashboard', key}),
  signal: AbortSignal.timeout(30000),
});
const data = await response.json();
requireThat(
  response.ok && data.ok && Array.isArray(data.leases) && Array.isArray(data.rent_ledger),
  'Check the deployed export and key',
);
delete data.ok;
writeFileSync(file, JSON.stringify(data, null, 2), {flag: 'wx', mode: 0o600});
console.log('Saved a new snapshot for review. No database records changed.');
