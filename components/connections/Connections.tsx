'use client';

/**
 * Connections: every service the hub talks to, checked live. Paste a key and it is saved to .env.local on
 * this computer (never in git) and checked at once. To add a service, ask Claude: "connect <service>"
 * (the add-connection skill), or see lib/connections/_template.ts.
 */
import { fmtDayMonth } from '@/lib/format';
import { useState } from 'react';
import { GButton, GErrorLine, GInput, GTag, useToast } from '@/components/g';
import { Glass, GlassLabel, StatCards } from '@/components/hq';
import { PageHero } from '@/components/shell/PageHero';
import type { ConnectionStatus } from '@/lib/connections/status';
import type { Run } from '@/lib/jobs';
import '@/components/board/content.css';
import './connections.css';

const JOB_LABEL: Record<string, string> = { scan: 'Scan', watch: 'Gemini watch', breakdown: 'Creator breakdown' };
const when = (iso: string) => {
  const d = new Date(iso);
  return `${fmtDayMonth(iso)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function Connections({ initial, runs }: { initial: ConnectionStatus[]; runs: Run[] }) {
  const [list, setList] = useState(initial);
  const working = list.filter((c) => c.ok).length;
  const needed = list.filter((c) => c.required && !c.ok);
  const lastFail = runs.find((r) => r.status === 'failed');
  return (
    <div className="cx-hq">
      <PageHero title="Connections" subtitle="Every service the hub uses, checked live. Your keys stay on this computer." />
      <StatCards
        items={[
          { label: 'Connected', value: `${working} of ${list.length}`, sub: 'Checked just now', tone: working === list.length ? 'up' : undefined },
          { label: 'Needs you', value: needed.length, sub: needed.length ? needed.map((c) => c.name).join(', ') : 'Nothing', tone: needed.length ? 'warn' : 'up' },
          { label: 'Last job', value: runs[0] ? JOB_LABEL[runs[0].job] ?? runs[0].job : null, sub: runs[0] ? `${runs[0].status} · ${when(runs[0].startedAt)}` : undefined, empty: 'Nothing has run yet' },
          { label: 'Last failure', value: lastFail ? JOB_LABEL[lastFail.job] ?? lastFail.job : 'None', sub: lastFail ? when(lastFail.startedAt) : 'All jobs fine', tone: lastFail ? 'down' : 'up' },
        ]}
      />
      <div className="cn-grid">
        {list.map((c) => <ConnectionCard key={c.id} c={c} onChanged={setList} />)}
        <Glass className="cn-card cn-add">
          <h3 className="cx-title serif">Add a connection</h3>
          <p className="cx-cap">Want the hub to use another service (an editor, a scheduler, your analytics)? In Claude Code, in this folder, say:</p>
          <p className="cn-say">“connect &lt;service&gt; to my content hub”</p>
          <p className="cx-cap">Claude adds it here with its own live check. Then paste its key on its card.</p>
        </Glass>
      </div>
      <Glass>
        <div className="cx-head">
          <div>
            <h2 className="cx-title serif">Recent jobs</h2>
            <p className="cx-cap">Scans, Gemini watches and creator breakdowns. Logs are in data/logs/.</p>
          </div>
        </div>
        {runs.length === 0 ? (
          <p className="cx-cap">Nothing has run yet.</p>
        ) : (
          <ul className="cx-list">
            {runs.map((r) => (
              <li key={r.id} className="cn-run">
                <span>{JOB_LABEL[r.job] ?? r.job}{r.detail && r.status !== 'failed' ? ` · ${r.detail}` : ''}</span>
                <span className="cx-pill" data-tone={r.status === 'done' ? 'ok' : r.status === 'failed' ? 'err' : 'warn'}>{r.status === 'done' ? 'Done' : r.status === 'failed' ? 'Failed' : 'Running'}</span>
                <span className="cx-rowmeta">{when(r.startedAt)}{r.status === 'failed' && r.detail ? ` · ${r.detail}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </Glass>
    </div>
  );
}

function ConnectionCard({ c, onChanged }: { c: ConnectionStatus; onChanged: (l: ConnectionStatus[]) => void }) {
  const { toast } = useToast();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = async (name: string, value: string) => {
    setBusy(name);
    setError(null);
    const res = await fetch('/api/connections', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, value }) }).catch(() => null);
    const out = (await res?.json().catch(() => null)) as { ok?: boolean; error?: string; connections?: ConnectionStatus[] } | null;
    setBusy(null);
    if (!out?.ok || !out.connections) return setError(out?.error ?? 'The app could not be reached.');
    onChanged(out.connections);
    setValues((v) => ({ ...v, [name]: '' }));
    const now = out.connections.find((x) => x.id === c.id);
    toast({ text: value ? (now?.ok ? `${c.name} connected` : `Saved, but ${c.name} says: ${now?.detail}`) : 'Key removed', tone: now?.ok || !value ? 'ok' : 'err' });
  };
  return (
    <Glass className="cn-card" data-ok={c.ok || undefined}>
      <div className="cn-head">
        <h3 className="cx-title serif">{c.name}</h3>
        <span className="cx-pill" data-tone={c.ok ? 'ok' : c.required ? 'err' : 'warn'}>{c.ok ? 'Connected' : c.required ? 'Needs you' : 'Not set'}</span>
      </div>
      <p className="cn-what">{c.what}</p>
      <p className="cn-detail" data-ok={c.ok || undefined}>{c.detail}</p>
      {c.keys.map((k) => (
        <form
          key={k.name}
          className="cn-key"
          onSubmit={(e) => {
            e.preventDefault();
            if (values[k.name]?.trim()) void save(k.name, values[k.name]);
          }}
        >
          <GlassLabel>{`${k.label} · ${k.name}${k.set ? ` · saved ${k.set}` : ''}`}</GlassLabel>
          <div className="cn-row">
            <GInput type="password" autoComplete="off" value={values[k.name] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [k.name]: e.target.value }))} placeholder={k.set ? 'Paste a new key to replace it' : 'Paste it here'} aria-label={`${c.name} ${k.label}`} />
            <GButton type="submit" variant="ink" busy={busy === k.name} disabled={!values[k.name]?.trim()} disabledReason="Paste a key first">Save</GButton>
            {k.set && <GButton onClick={() => void save(k.name, '')} disabled={busy != null}>Remove</GButton>}
          </div>
          <span className="cn-where">Where to find it: {k.where}</span>
        </form>
      ))}
      {error && <GErrorLine align="left">{error}</GErrorLine>}
      <div className="cn-used">{c.usedBy.map((u) => <GTag key={u} size="xs" tone="outline">{u}</GTag>)}</div>
    </Glass>
  );
}
