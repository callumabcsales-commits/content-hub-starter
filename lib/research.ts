import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { readConfig } from '@/lib/config';
import { json, num, nowIso, str, withDb, type Row } from '@/lib/db';
import { creatorsFile, dataDir } from '@/lib/paths';

/**
 * The outlier research, read from data/research.db (written by research/scan.py, research/watch.py and
 * research/creator_breakdown.py). Reads never fail: missing tables just mean nothing has run yet.
 */

export type Segment = { start: number; end: number | null; text: string };

export type Creator = {
  handle: string;
  name: string;
  followers: number | null;
  medianViews: number | null;
  avatar: string | null;
  lastScanned: string | null;
};

/** What Gemini saw when the reel was saved (research/watch.py). */
export type Watch = { status: 'watching' | 'done' | 'failed'; error: string | null; watchedAt: string | null; result: Record<string, unknown> | null };

export type Reel = {
  permalink: string;
  code: string;
  handle: string;
  postedAt: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  /** views over the creator's usual views */
  multiple: number;
  caption: string;
  transcript: string;
  segments: Segment[];
  thumb: string | null;
  hook: string;
  hookWhy: string | null;
  format: string | null;
  structure: string | null;
  angle: string | null;
  cta: string | null;
  firstSeen: string | null;
  lowEngagement: boolean;
  hidden: boolean;
  watch: Watch | null;
};

export type BreakdownStatus = { status: 'running' | 'done' | 'failed'; step: string | null; posts: number | null; watched: number | null; startedAt: string | null; finishedAt: string | null; error: string | null };

export type Research = {
  creators: Creator[];
  reels: Reel[];
  hidden: number;
  /** reels that could not be transcribed */
  failed: number;
  lastScan: string | null;
  /** the handles in creators.txt */
  watched: string[];
  breakdowns: Record<string, BreakdownStatus>;
};

export const STALE_MS = 60 * 60_000;
export const HANDLE_RE = /^[a-z0-9._]{1,30}$/;
export const THUMB_RE = /^[A-Za-z0-9._-]+\.jpg$/;
export const codeOf = (permalink: string) => permalink.replace(/\/+$/, '').split('/').pop() ?? permalink;

/** The scripts save images as data/thumbs/<name>.jpg; the browser gets them through /api/thumb. */
export function thumbUrl(rel: unknown): string | null {
  if (typeof rel !== 'string' || !rel) return null;
  const name = path.basename(rel);
  return THUMB_RE.test(name) ? `/api/thumb/${encodeURIComponent(name)}` : null;
}

export function thumbFile(name: string): string | null {
  if (!THUMB_RE.test(name)) return null;
  const file = path.join(dataDir(), 'thumbs', name);
  return fs.existsSync(file) ? file : null;
}

function segmentsOf(raw: unknown): Segment[] {
  const v = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : null;
  if (!Array.isArray(v)) return [];
  return v.filter((s) => s && typeof s.start === 'number' && typeof s.text === 'string').map((s) => ({ start: s.start, end: typeof s.end === 'number' ? s.end : null, text: s.text }));
}

/** The breakdown hook, or the transcript's first sentence when there is none. */
function hookOf(hook: string | null, transcript: string): string {
  return hook || transcript.split(/(?<=[.!?])\s/)[0] || '';
}

/** Every transcribed outlier reel at or above the config's multiple, best first. */
export function readReels(opts: { includeHidden?: boolean } = {}): Reel[] {
  const min = readConfig().research.outlierMultiple;
  return withDb((db) => {
    const gone = new Set((db.prepare('select permalink from dismissed').all() as Row[]).map((r) => String(r.permalink)));
    const watches = new Map<string, Watch>();
    const stale = Date.now() - 20 * 60_000;
    for (const r of db.prepare('select * from visual').all() as Row[]) {
      let status = String(r.status) as Watch['status'];
      const result = json(r.result);
      if (status === 'watching' && new Date(String(r.started_at ?? 0)).getTime() < stale) status = 'failed';
      if (status === 'done' && !result) status = 'failed';
      watches.set(String(r.permalink), { status, error: str(r.error) ?? (status === 'failed' ? 'Took too long. Save it again to retry.' : null), watchedAt: str(r.watched_at), result });
    }
    const rows = db.prepare("select * from reels where status = 'transcribed' and multiple >= ? order by multiple desc").all(min) as Row[];
    return rows
      .map((r): Reel => {
        const permalink = String(r.permalink);
        const transcript = String(r.transcript ?? '');
        return {
          permalink,
          code: codeOf(permalink),
          handle: String(r.handle),
          postedAt: str(r.posted_at),
          views: num(r.views),
          likes: num(r.likes),
          comments: num(r.comments),
          multiple: num(r.multiple) ?? 0,
          caption: String(r.caption ?? ''),
          transcript,
          segments: segmentsOf(r.segments),
          thumb: thumbUrl(r.thumbnail_url),
          hook: hookOf(str(r.hook), transcript),
          hookWhy: str(r.hook_why),
          format: str(r.format),
          structure: str(r.structure),
          angle: str(r.angle),
          cta: str(r.cta),
          firstSeen: str(r.first_seen),
          lowEngagement: Number(r.low_engagement) === 1,
          hidden: gone.has(permalink),
          watch: watches.get(permalink) ?? null,
        };
      })
      .filter((r) => opts.includeHidden || !r.hidden);
  });
}

export function readResearch(): Research {
  const reels = readReels({ includeHidden: true });
  return withDb((db) => {
    const creators: Creator[] = (db.prepare('select * from creators order by followers desc').all() as Row[]).map((r) => ({
      handle: String(r.handle),
      name: str(r.name) ?? String(r.handle),
      followers: num(r.followers),
      medianViews: num(r.median_views),
      avatar: thumbUrl(r.profile_picture_url),
      lastScanned: str(r.last_scanned),
    }));
    const failed = Number((db.prepare("select count(*) as n from reels where status not in ('transcribed', 'new')").get() as Row).n ?? 0);
    const lastScan = creators.map((c) => c.lastScanned).filter((x): x is string => Boolean(x)).sort().pop() ?? null;
    const breakdowns: Record<string, BreakdownStatus> = {};
    for (const r of db.prepare('select handle, status, step, posts, watched, started_at, finished_at, error from creator_breakdown').all() as Row[]) {
      const stale = String(r.status) === 'running' && Date.now() - new Date(String(r.started_at ?? 0)).getTime() > STALE_MS;
      breakdowns[String(r.handle)] = {
        status: stale ? 'failed' : (String(r.status) as BreakdownStatus['status']),
        step: stale ? null : str(r.step),
        posts: num(r.posts),
        watched: num(r.watched),
        startedAt: str(r.started_at),
        finishedAt: str(r.finished_at),
        error: stale ? 'Took too long. Run it again.' : str(r.error),
      };
    }
    return { creators, reels: reels.filter((r) => !r.hidden), hidden: reels.filter((r) => r.hidden).length, failed, lastScan, watched: readHandles(), breakdowns };
  });
}

/** Hide a reel from the list (Not for me), or bring it back. */
export function setHidden(permalink: string, hidden: boolean) {
  withDb((db) => {
    if (hidden) db.prepare('insert or ignore into dismissed values (?, ?)').run(permalink, nowIso());
    else db.prepare('delete from dismissed where permalink = ?').run(permalink);
  });
}

export function reelExists(permalink: string): boolean {
  return withDb((db) => Boolean(db.prepare('select 1 from reels where permalink = ?').get(permalink)));
}

/* ── creators.txt: the handles the scan watches ─────────────────────────── */

export const HandleSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '').toLowerCase())
  .pipe(z.string().regex(HANDLE_RE, 'An Instagram handle is up to 30 letters, digits, dots or underscores'));

function lines(): string[] {
  try {
    return fs.readFileSync(creatorsFile(), 'utf8').split(/\r?\n/);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
}
const isHandle = (l: string) => l.trim() !== '' && !l.trim().startsWith('#');
const handleOf = (l: string) => l.trim().replace(/^@/, '').toLowerCase();

export function readHandles(): string[] {
  return lines().filter(isHandle).map(handleOf);
}

function writeLines(out: string[]) {
  while (out.length && out[out.length - 1].trim() === '') out.pop();
  const tmp = `${creatorsFile()}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, out.join('\n') + '\n');
  fs.renameSync(tmp, creatorsFile());
}

export function addHandle(raw: string): string[] {
  const handle = HandleSchema.parse(raw);
  const all = lines();
  if (!all.filter(isHandle).some((l) => handleOf(l) === handle)) writeLines([...all, handle]);
  return readHandles();
}

export function removeHandle(raw: string): string[] {
  const handle = HandleSchema.parse(raw);
  writeLines(lines().filter((l) => !(isHandle(l) && handleOf(l) === handle)));
  return readHandles();
}

/* ── one creator's breakdown (research/creator_breakdown.py) ─────────────── */

export type BreakdownPost = { permalink: string; code: string; postedAt: string | null; kind: string | null; views: number | null; stage: string | null; summary: string | null; hook: string | null; cta: string | null };
export type Breakdown = {
  handle: string;
  status: 'running' | 'done' | 'failed';
  step: string | null;
  error: string | null;
  bio: string | null;
  website: string | null;
  followers: number | null;
  finishedAt: string | null;
  result: Record<string, unknown> | null;
  posts: BreakdownPost[];
};

export function readBreakdown(handle: string): Breakdown | null {
  return withDb((db) => {
    const r = db.prepare('select * from creator_breakdown where handle = ?').get(handle) as Row | undefined;
    if (!r) return null;
    const stale = String(r.status) === 'running' && Date.now() - new Date(String(r.started_at ?? 0)).getTime() > STALE_MS;
    const posts = (db.prepare("select * from creator_posts where handle = ? and status = 'done' order by posted_at desc").all(handle) as Row[]).map((p) => {
      const res = json(p.result) ?? {};
      return {
        permalink: String(p.permalink),
        code: codeOf(String(p.permalink)),
        postedAt: str(p.posted_at),
        kind: str(p.kind),
        views: num(p.views),
        stage: str(res.funnel_stage),
        summary: str(res.summary),
        hook: str(res.hook),
        cta: str(res.cta),
      };
    });
    return {
      handle,
      status: stale ? 'failed' : (String(r.status) as Breakdown['status']),
      step: stale ? null : str(r.step),
      error: stale ? 'Took too long. Run it again.' : str(r.error),
      bio: str(r.bio),
      website: str(r.website),
      followers: num(r.followers),
      finishedAt: str(r.finished_at),
      result: json(r.result),
      posts,
    };
  });
}
