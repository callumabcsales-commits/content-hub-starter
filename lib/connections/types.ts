/**
 * A connection is one file in lib/connections/: a service the hub talks to. To add one, copy _template.ts,
 * fill it in, and list it in index.ts. The Connections page shows it, saves its key to .env.local and runs
 * its check. The add-connection skill (.claude/skills/add-connection) walks Claude through it.
 */
export type CheckResult = { ok: true; detail: string } | { ok: false; detail: string };

export type Connection = {
  /** Short id, lowercase. */
  id: string;
  /** What the person calls it. */
  name: string;
  /** One line: what the hub uses it for. */
  what: string;
  /** The keys it needs, saved in .env.local. Empty for a tool that runs on this Mac (like Claude Code). */
  keys: { name: string; label: string; where: string }[];
  /** Which pages or jobs use it. */
  usedBy: string[];
  /** false = the hub works without it. */
  required: boolean;
  /** A cheap, read-only call that proves it works. Gets the keys from .env.local. Must never spend money. */
  check: (env: Record<string, string>) => Promise<CheckResult>;
};

/** fetch with a time limit, for checks. */
export async function getJson(url: string, init: RequestInit = {}, ms = 10_000): Promise<{ status: number; body: unknown }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: 'no-store' });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  } finally {
    clearTimeout(t);
  }
}

export const missing = (key: string): CheckResult => ({ ok: false, detail: `No ${key} yet. Paste it in below.` });
