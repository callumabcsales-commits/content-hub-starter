import { execFile } from 'node:child_process';
import { getCard, updateCard, type PipelineError } from '@/lib/pipeline';
import { stageLabel } from '@/lib/board';
import { readConfig } from '@/lib/config';
import { ROOT } from '@/lib/paths';

/**
 * Write my script: runs Claude Code (the `claude` command, on your own Claude plan) in this repo, where it
 * loads the script-reel skill (.claude/skills/script-reel). Every rule for how scripts are written lives in
 * that skill: change the skill, never this file. Claude answers with the script; this file saves it to the card.
 */

export type ScriptJob = { running: boolean; error: string | null };
const g = globalThis as { __scriptJobs?: Map<number, ScriptJob> };
const jobs = (g.__scriptJobs ??= new Map());
export const scriptJob = (id: number) => jobs.get(id) ?? null;

export function scriptPrompt(id: number, withNotes: boolean): string {
  const card = getCard(id);
  if (!card) throw new Error('No such card.');
  const stages = readConfig().stages;
  const lines = [
    'Use the script-reel skill to write the script for this card on the content board.',
    `Card ${card.id}: "${card.title}" · mode: ${card.scriptMode === 'remake' ? 'Remake this reel' : 'Script my idea'} · funnel: ${card.goal ?? 'middle'} · stage: ${stageLabel(stages, card.stage)}${card.permalink ? ` · reel: ${card.permalink}` : ''}`,
  ];
  if (card.note.trim()) lines.push(`${withNotes ? 'Build the script around my notes' : 'My notes on the card'}:\n${card.note.trim()}`);
  if (card.script.trim()) lines.push(`The card already has this draft. Improve it:\n${card.script.trim()}`);
  lines.push('Nobody is watching this run, so do not ask questions. Your final message is the finished script and nothing else.');
  return lines.join('\n\n');
}

function runClaude(prompt: string): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const args = ['-p', prompt, '--output-format', 'json', '--max-turns', '60', '--permission-mode', 'acceptEdits', '--allowedTools', 'Bash Read Glob Grep Skill', '--strict-mcp-config'];
  return new Promise((resolve) => {
    const child = execFile(process.env.CLAUDE_BIN || 'claude', args, { cwd: ROOT, timeout: 20 * 60_000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        const missing = (err as NodeJS.ErrnoException).code === 'ENOENT';
        let reason = String(stderr).trim();
        try {
          reason = (JSON.parse(String(stdout)) as { result?: string }).result || reason;
        } catch {}
        if (/authenticate|log ?in|expired/i.test(reason)) reason = `${reason}. Run claude in a terminal and sign in again, then press the button again.`;
        resolve({ ok: false, error: missing ? 'Claude Code is not installed. Install it (see README), sign in, then try again.' : (reason || 'Claude Code stopped with an error.').slice(0, 400) });
        return;
      }
      try {
        const out = JSON.parse(String(stdout)) as { result?: string; is_error?: boolean };
        if (out.is_error || !out.result?.trim()) resolve({ ok: false, error: (out.result || 'Claude answered with nothing.').slice(0, 400) });
        else resolve({ ok: true, text: out.result.trim() });
      } catch {
        resolve({ ok: false, error: 'Claude’s answer could not be read.' });
      }
    });
    child.stdin?.end();
  });
}

/** Start writing. Returns at once; scriptJob(id) says when it is done. */
export function startScript(id: number, withNotes: boolean): { ok: true } | { ok: false; status: number; error: string } {
  const card = getCard(id);
  if (!card) return { ok: false, status: 404, error: 'No such card.' };
  if (withNotes && !card.note.trim()) return { ok: false, status: 400, error: 'Add your notes first.' };
  if (jobs.get(id)?.running) return { ok: false, status: 409, error: 'Already writing this script.' };
  const job: ScriptJob = { running: true, error: null };
  jobs.set(id, job);
  void runClaude(scriptPrompt(id, withNotes)).then((res) => {
    job.running = false;
    if (!res.ok) job.error = `The script didn't get written: ${res.error}`;
    else {
      try {
        updateCard(id, { script: res.text });
      } catch (e) {
        job.error = `Couldn't save the script: ${(e as PipelineError).message}`;
      }
    }
  });
  return { ok: true };
}
