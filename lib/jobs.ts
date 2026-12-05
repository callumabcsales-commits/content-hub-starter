import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { nowIso, withDb, type Row } from '@/lib/db';
import { dataDir, researchScripts, ROOT } from '@/lib/paths';

/**
 * The background jobs: research/*.py, started from a button and left running on their own. Each run is a
 * row in the `runs` table and a log in data/logs/. One run of each job at a time.
 */
export const JOBS = {
  scan: { script: 'scan.py', label: 'Scan' },
  watch: { script: 'watch.py', label: 'Gemini watch' },
  breakdown: { script: 'creator_breakdown.py', label: 'Creator breakdown' },
} as const;
export type JobName = keyof typeof JOBS;

export type Run = { id: number; job: string; startedAt: string; finishedAt: string | null; status: 'running' | 'done' | 'failed'; detail: string | null };

const toRun = (r: Row): Run => ({
  id: Number(r.id), job: String(r.job), startedAt: String(r.started_at), finishedAt: r.finished_at ? String(r.finished_at) : null,
  status: String(r.status) as Run['status'], detail: r.detail ? String(r.detail) : null,
});

/** The latest run of a job (a run still "running" after 3 hours counts as failed: the Mac slept or it crashed). */
export function lastRun(job: JobName): Run | null {
  const r = withDb((db) => db.prepare('select * from runs where job = ? order by id desc limit 1').get(job) as Row | undefined);
  if (!r) return null;
  const run = toRun(r);
  if (run.status === 'running' && Date.now() - new Date(run.startedAt).getTime() > 3 * 3600_000) return { ...run, status: 'failed', detail: 'Stopped without finishing. Run it again.' };
  return run;
}

export function recentRuns(limit = 10): Run[] {
  return withDb((db) => (db.prepare('select * from runs order by id desc limit ?').all(limit) as Row[]).map(toRun));
}

/** The python to use: the repo's .venv if there is one, else python3 on the PATH. Stdlib only, so either works. */
function python(): string {
  const venv = path.join(ROOT, '.venv', 'bin', 'python');
  return fs.existsSync(venv) ? venv : 'python3';
}

/** Start a job in the background. Returns false when one of the same kind (and same argument) is already running. */
export function startJob(job: JobName, args: string[] = []): { started: boolean; reason?: string } {
  const key = args.join(' ');
  const since = new Date(Date.now() - 3 * 3600_000).toISOString();
  const busy = withDb((db) => db.prepare("select detail from runs where job = ? and status = 'running' and started_at > ?").all(job, since) as Row[])
    .some((r) => job === 'scan' || String(r.detail ?? '') === key);
  if (busy) return { started: false, reason: `${JOBS[job].label} is already running${key ? ` for ${key}` : ''}.` };
  const id = withDb((db) => Number(db.prepare("insert into runs (job, started_at, status, detail) values (?, ?, 'running', ?)").run(job, nowIso(), key || null).lastInsertRowid));
  const logs = path.join(dataDir(), 'logs');
  fs.mkdirSync(logs, { recursive: true });
  const out = fs.openSync(path.join(logs, `${job}-${new Date().toISOString().slice(0, 10)}.log`), 'a');
  const env = { ...process.env, PYTHONUNBUFFERED: '1', HUB_DATA_DIR: dataDir(), PATH: ['/opt/homebrew/bin', '/usr/local/bin', process.env.PATH ?? '/usr/bin:/bin'].join(':') };
  const child = spawn(python(), ['-I', path.join(researchScripts(), JOBS[job].script), ...args], { cwd: ROOT, detached: true, stdio: ['ignore', out, out], env });
  const finish = (status: 'done' | 'failed', detail?: string) =>
    withDb((db) => db.prepare('update runs set status = ?, finished_at = ?, detail = coalesce(?, detail) where id = ? and status = ?').run(status, nowIso(), detail ?? null, id, 'running'));
  child.on('error', (e) => finish('failed', `Couldn't start Python: ${e.message}`));
  child.on('exit', (code) => finish(code === 0 ? 'done' : 'failed', code === 0 ? undefined : `Stopped with an error. See data/logs/${job}-*.log`));
  child.unref();
  fs.closeSync(out);
  return { started: true };
}
