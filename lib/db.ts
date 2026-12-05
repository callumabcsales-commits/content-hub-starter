import fs from 'node:fs';
import Database from 'better-sqlite3';
import { dataDir, dbFile } from '@/lib/paths';

export type Sqlite = InstanceType<typeof Database>;
export type Row = Record<string, unknown>;

/**
 * One SQLite file, data/research.db, shared by the app and the Python scripts in research/.
 * Every table is made here on first open, so the app works before the first scan. The scripts make
 * the same tables (create if not exists), so either side can go first.
 */
const SCHEMA = `
create table if not exists creators (
  handle text primary key, name text, followers integer, median_views real,
  reels_checked integer, last_scanned text, profile_picture_url text);
create table if not exists reels (
  permalink text primary key, handle text, posted_at text, views integer, likes integer, comments integer,
  multiple real, caption text, status text, transcript text, transcript_source text, segments text,
  thumbnail_url text, hook text, hook_why text, format text, structure text, angle text, cta text,
  scanned_at text, first_seen text, low_engagement integer);
create table if not exists visual (
  permalink text primary key, status text not null, model text, result text, error text,
  usage text, started_at text, watched_at text);
create table if not exists dismissed (permalink text primary key, dismissed_at text);
create table if not exists creator_posts (
  permalink text primary key, handle text not null, posted_at text, kind text,
  views integer, likes integer, comments integer, caption text,
  status text not null, result text, error text, usage text, watched_at text);
create table if not exists creator_breakdown (
  handle text primary key, status text not null, step text, posts integer, watched integer,
  bio text, website text, followers integer, result text, error text, model text, usage text,
  started_at text, finished_at text);
create table if not exists runs (
  id integer primary key, job text not null, started_at text not null, finished_at text,
  status text not null, detail text);
create table if not exists pipeline (
  id integer primary key, permalink text, title text not null, source text not null default 'idea',
  note text not null default '', stage text not null, script text not null default '',
  goal text, script_mode text, posted_url text, created_at text not null, updated_at text not null);
create index if not exists pipeline_stage on pipeline (stage, updated_at);
`;

let ready = false;

/** Open the database (made on first use). Close it when done. */
export function openDb(): Sqlite {
  fs.mkdirSync(dataDir(), { recursive: true });
  const db = new Database(dbFile(), { timeout: 10_000 });
  if (!ready) {
    db.pragma('journal_mode = WAL');
    db.exec(SCHEMA);
    ready = true;
  }
  return db;
}

export function withDb<T>(fn: (db: Sqlite) => T): T {
  const db = openDb();
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
export const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export function json(v: unknown): Record<string, unknown> | null {
  try {
    return typeof v === 'string' && v ? (JSON.parse(v) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
