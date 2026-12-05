import fs from 'node:fs';
import { envFile } from '@/lib/paths';

/**
 * Keys live in .env.local at the repo root, one KEY=value per line. The app and the Python scripts both
 * read this file on every use, so a key saved on the Connections page works at once, no restart.
 * The file is in .gitignore: keys never go to GitHub.
 */
export function readEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  let text = '';
  try {
    text = fs.readFileSync(envFile(), 'utf8');
  } catch {
    return out;
  }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

export const KEY_NAME_RE = /^[A-Z][A-Z0-9_]{1,60}$/;

/** Set (or clear, with an empty value) one key, keeping every other line as it was. */
export function writeEnvKey(name: string, value: string) {
  if (!KEY_NAME_RE.test(name)) throw new Error('A key name is CAPITALS, digits and underscores');
  if (/[\r\n]/.test(value)) throw new Error('A key is one line');
  let lines: string[] = [];
  try {
    lines = fs.readFileSync(envFile(), 'utf8').split(/\r?\n/);
  } catch {
    /* first key */
  }
  const i = lines.findIndex((l) => l.match(/^\s*([A-Z0-9_]+)\s*=/)?.[1] === name);
  const line = `${name}=${value.trim()}`;
  if (i >= 0) {
    if (value.trim()) lines[i] = line;
    else lines.splice(i, 1);
  } else if (value.trim()) {
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    lines.push(line);
  }
  fs.writeFileSync(envFile(), lines.join('\n').replace(/\n*$/, '\n'), { mode: 0o600 });
}

/** The last 4 characters, for showing that a key is set without showing the key. */
export const hint = (v: string | undefined) => (v ? `…${v.slice(-4)}` : null);
