// npm run doctor: checks this Mac has what the hub needs, and says how to fix what's missing.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const rows = [];
const check = (name, fn, fix) => {
  try {
    const detail = fn();
    rows.push([true, name, detail || 'ok']);
  } catch {
    rows.push([false, name, fix]);
  }
};
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

check('Node 20+', () => {
  const v = process.versions.node;
  if (Number(v.split('.')[0]) < 20) throw new Error();
  return v;
}, 'Install Node 20 or newer from nodejs.org');
check('Python 3', () => run('python3', ['--version']), 'Install Python 3 from python.org (macOS: xcode-select --install)');
check('ffmpeg', () => run('ffmpeg', ['-version']).split('\n')[0].split(' ').slice(0, 3).join(' '), 'brew install ffmpeg');
check('Claude Code', () => run(process.env.CLAUDE_BIN || 'claude', ['--version']), 'npm install -g @anthropic-ai/claude-code, then run claude once to sign in');
check('Packages installed', () => {
  if (!fs.existsSync('node_modules/better-sqlite3')) throw new Error();
  return 'node_modules';
}, 'npm install');
check('Profile filled in', () => {
  if (fs.readFileSync('profile/me.md', 'utf8').includes('FILL ME IN')) throw new Error();
  return 'profile/me.md';
}, 'Run /setup in Claude Code');
check('Creators listed', () => {
  const n = fs.readFileSync('creators.txt', 'utf8').split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length;
  if (!n) throw new Error();
  return `${n} creators`;
}, 'Add creators on the Research page or in creators.txt');
check('Keys saved', () => {
  const env = fs.existsSync('.env.local') ? fs.readFileSync('.env.local', 'utf8') : '';
  const missing = ['APIFY_API_TOKEN', 'GEMINI_API_KEY', 'GROQ_API_KEY'].filter((k) => !new RegExp(`^${k}=.+`, 'm').test(env));
  if (missing.length) throw new Error();
  return 'Apify, Gemini, Groq';
}, 'Paste them on localhost:4300/connections');

for (const [good, name, detail] of rows) console.log(`${good ? '✓' : '✗'} ${name.padEnd(20)} ${detail}`);
const bad = rows.filter((r) => !r[0]).length;
console.log(bad ? `\n${bad} to fix. Then npm run dev and open http://localhost:4300` : '\nAll set. npm run dev, then open http://localhost:4300');
