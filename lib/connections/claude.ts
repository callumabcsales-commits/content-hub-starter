import { execFile } from 'node:child_process';
import type { Connection } from './types';

/** Claude Code on this Mac, signed in to your own Claude plan. No key: it uses your login. */
export const claude: Connection = {
  id: 'claude',
  name: 'Claude Code',
  what: 'Writes your scripts (script-reel skill) and each creator’s strategy. Runs on your Claude plan.',
  keys: [],
  usedBy: ['Write my script', 'Creator breakdowns'],
  required: true,
  check: () =>
    new Promise((resolve) => {
      execFile(process.env.CLAUDE_BIN || 'claude', ['--version'], { timeout: 10_000 }, (err, stdout) => {
        if (err) resolve({ ok: false, detail: 'The claude command was not found. Install Claude Code, then run claude once to sign in.' });
        else resolve({ ok: true, detail: `Installed (${String(stdout).trim()})` });
      });
    }),
};
