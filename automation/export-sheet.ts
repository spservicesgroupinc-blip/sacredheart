import 'dotenv/config';
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {sheetUrl, readSheetExport} from './sheet.ts';
import {requireThat} from './engine.ts';

const {PM_EXPORT_KEY: key, PM_IMPORT_FILE: file} = process.env;
requireThat(
  key &&
    key.length >= 32 &&
    file &&
    path.isAbsolute(file) &&
    !path.resolve(file).startsWith(process.cwd()),
  'Set the export key and a private absolute file path',
);
const data = await readSheetExport(sheetUrl(), key);
delete data.ok;
writeFileSync(file, JSON.stringify(data, null, 2), {flag: 'wx', mode: 0o600});
console.log('Saved a new snapshot for review. No database records changed.');
