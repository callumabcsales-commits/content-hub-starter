import path from 'node:path';

/** The repo folder (where `npm run dev` runs). */
export const ROOT = process.cwd();

/** Everything the hub stores: research.db, thumbnails, logs. Not in git. */
export function dataDir(): string {
  return process.env.DATA_DIR || path.join(ROOT, 'data');
}

/** The SQLite file the scripts and the app share. */
export const dbFile = () => path.join(dataDir(), 'research.db');

/** The Python scripts that do the research (scan, watch, breakdown). */
export const researchScripts = () => path.join(ROOT, 'research');

/** Your keys. Read by the app and by the Python scripts. Never in git. */
export const envFile = () => process.env.HUB_ENV_FILE || path.join(ROOT, '.env.local');

/** The creators the scan watches, one Instagram handle per line. */
export const creatorsFile = () => path.join(ROOT, 'creators.txt');
