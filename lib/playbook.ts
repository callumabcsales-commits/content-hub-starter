import fs from 'node:fs';
import path from 'node:path';
import { dataDir, ROOT } from '@/lib/paths';

/** playbook.md (written by the playbook skill) and the three reports the scan writes into data/. */
export type Doc = { name: string; file: string; text: string | null; updated: string | null };

function read(file: string): { text: string | null; updated: string | null } {
  try {
    return { text: fs.readFileSync(file, 'utf8'), updated: fs.statSync(file).mtime.toISOString() };
  } catch {
    return { text: null, updated: null };
  }
}

export function readPlaybook(): { playbook: Doc; reports: Doc[] } {
  const pb = path.join(ROOT, 'playbook.md');
  const reports = [
    ['Hook patterns', 'hook-patterns.md'],
    ['Formats that win', 'format-finder.md'],
    ['Topics that win', 'topic-buckets.md'],
  ].map(([name, f]) => ({ name, file: `data/${f}`, ...read(path.join(dataDir(), f)) }));
  return { playbook: { name: 'Playbook', file: 'playbook.md', ...read(pb) }, reports };
}
