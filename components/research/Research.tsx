'use client';

/**
 * Research: the creators you watch, their outlier reels (posts that beat their usual views), and each
 * reel's breakdown. Save a reel to put it on the board; Gemini then watches it frame by frame.
 */
import { fmtDayMonth } from '@/lib/format';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, X } from 'lucide-react';
import { GButton, GEmpty, GErrorLine, GInput, GSegmented, GSelect, GTag, useToast } from '@/components/g';
import { Drawer, Glass, GlassLabel, StatCards } from '@/components/hq';
import { PageHero } from '@/components/shell/PageHero';
import type { Goal } from '@/lib/board';
import type { Run } from '@/lib/jobs';
import type { Reel, Research as Data } from '@/lib/research';
import '@/components/board/content.css';
import './research.css';

type Res<T> = { ok: true; data: T } | { ok: false; error: string };
async function send<T>(url: string, method: string, body?: unknown): Promise<Res<T>> {
  try {
    const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) return { ok: false, error: json.error ?? `The app answered ${res.status}.` };
    return { ok: true, data: json as T };
  } catch (e) {
    return { ok: false, error: `Could not reach the app: ${(e as Error).message}` };
  }
}

const fmt = (n: number | null) => (n == null ? '–' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const day = (iso: string | null) => (iso ? fmtDayMonth(iso) : '–');
type Sort = 'multiple' | 'views' | 'newest';

export function Research({ data, scan, savedOnBoard, multiple }: { data: Data; scan: Run | null; savedOnBoard: string[]; multiple: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [handles, setHandles] = useState(data.watched);
  const [adding, setAdding] = useState('');
  const [run, setRun] = useState<Run | null>(scan);
  const [error, setError] = useState<string | null>(null);
  const [who, setWho] = useState('all');
  const [sort, setSort] = useState<Sort>('multiple');
  const [open, setOpen] = useState<Reel | null>(null);
  const saved = useMemo(() => new Set(savedOnBoard), [savedOnBoard]);

  // While a scan runs, check every 10 s; refresh the page data when it ends.
  useEffect(() => {
    if (run?.status !== 'running') return;
    const t = setInterval(async () => {
      const res = await send<{ run: Run | null }>('/api/research/scan', 'GET');
      if (res.ok && res.data.run?.status !== 'running') {
        setRun(res.data.run);
        router.refresh();
        toast({ text: res.data.run?.status === 'done' ? 'Scan finished' : 'The scan stopped with an error', tone: res.data.run?.status === 'done' ? 'ok' : 'err' });
      }
    }, 10_000);
    return () => clearInterval(t);
  }, [run?.status, router, toast]);

  const latest = data.lastScan ? data.reels.filter((r) => r.firstSeen && r.firstSeen.slice(0, 10) === data.lastScan!.slice(0, 10)).length : 0;
  const top = data.reels[0];
  const reels = data.reels
    .filter((r) => who === 'all' || r.handle === who)
    .sort((a, b) => (sort === 'views' ? (b.views ?? 0) - (a.views ?? 0) : sort === 'newest' ? String(b.postedAt).localeCompare(String(a.postedAt)) : b.multiple - a.multiple));

  const change = async (method: 'POST' | 'DELETE', handle: string) => {
    setError(null);
    const res = await send<{ handles: string[] }>('/api/research/creators', method, { handle });
    if (!res.ok) return setError(res.error);
    setHandles(res.data.handles);
    if (method === 'POST') setAdding('');
  };
  const startScan = async () => {
    setError(null);
    const res = await send<{ run: Run }>('/api/research/scan', 'POST');
    if (!res.ok) return setError(res.error);
    setRun(res.data.run);
    toast({ text: 'Scan started. It takes a few minutes per creator.', tone: 'ok' });
  };

  return (
    <div className="cx-hq rs">
      <PageHero title="Research" subtitle={`Reels that did ${multiple}x or more of their creator’s usual views, and why they worked.`} />
      <StatCards
        items={[
          { label: 'Last scan', value: data.lastScan ? day(data.lastScan) : null, sub: run?.status === 'running' ? 'Scanning now' : `${data.creators.length} creators scanned`, empty: 'Not scanned yet' },
          { label: 'Outlier reels', value: data.reels.length, sub: `${latest} new in the last scan` },
          { label: 'On the board', value: savedOnBoard.length, sub: 'Saved from here' },
          { label: 'Top multiple', value: top ? `${top.multiple.toFixed(1)}x` : null, sub: top ? `@${top.handle}, ${fmt(top.views)} views` : undefined, empty: 'No outliers yet' },
        ]}
      />

      <Glass>
        <div className="cx-head">
          <div>
            <h2 className="cx-title serif">Creators you watch</h2>
            <p className="cx-cap">The scan pulls each one’s latest posts through Apify, finds their outliers and transcribes them.</p>
          </div>
          <div className="cx-actions">
            {run?.status === 'running' ? <span className="cx-pill" data-tone="warn">Scanning since {new Date(run.startedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span> : run?.status === 'failed' ? <span className="cx-pill" data-tone="err">Last scan failed</span> : null}
            <GButton variant="ink" onClick={() => void startScan()} disabled={run?.status === 'running' || handles.length === 0} disabledReason={handles.length === 0 ? 'Add a creator first' : 'A scan is running'}>Scan now</GButton>
          </div>
        </div>
        {run?.status === 'failed' && run.detail && <p className="cx-banner">{run.detail}</p>}
        <div className="rs-handles">
          {handles.length === 0 && <span className="cx-cap">No creators yet. Add the accounts in your niche whose content you want to learn from.</span>}
          {handles.map((h) => (
            <span key={h} className="rs-handle">
              @{h}
              <button type="button" aria-label={`Stop watching @${h}`} onClick={() => void change('DELETE', h)}><X size={12} /></button>
            </span>
          ))}
          <form
            className="rs-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (adding.trim()) void change('POST', adding);
            }}
          >
            <GInput value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="@handle or profile link" aria-label="Add a creator" />
            <GButton type="submit" disabled={!adding.trim()} disabledReason="Type a handle first">Add</GButton>
          </form>
        </div>
        {error && <GErrorLine align="left">{error}</GErrorLine>}
      </Glass>

      <Glass size="stage">
        <div className="cx-head">
          <div>
            <h2 className="cx-title serif">Outliers</h2>
            <p className="cx-cap">{reels.length} reel{reels.length === 1 ? '' : 's'}. Open one for the hook, the beats and the transcript.{data.hidden ? ` ${data.hidden} hidden.` : ''}</p>
          </div>
          <div className="cx-actions">
            <GSelect aria-label="Creator" value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="all">All creators</option>
              {data.creators.map((c) => <option key={c.handle} value={c.handle}>@{c.handle}</option>)}
            </GSelect>
            <GSegmented<Sort> label="Sort" value={sort} onChange={setSort} options={[{ value: 'multiple', label: 'Multiple' }, { value: 'views', label: 'Views' }, { value: 'newest', label: 'Newest' }]} />
          </div>
        </div>
        {reels.length === 0 ? (
          <GEmpty inline title={data.lastScan ? 'No outliers for this filter' : 'Nothing scanned yet'} body={data.lastScan ? 'Try All creators.' : 'Add creators above, check Connections, then press Scan now.'} />
        ) : (
          <div className="rs-grid">
            {reels.map((r) => (
              <button key={r.permalink} type="button" className="rs-card" onClick={() => setOpen(r)}>
                {r.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.thumb} alt="" loading="lazy" />
                ) : <span className="rs-nothumb" />}
                <span className="rs-mult serif">{r.multiple.toFixed(1)}x</span>
                {saved.has(r.permalink) && <span className="rs-flag">On the board</span>}
                <span className="rs-body">
                  <span className="rs-hook">{r.hook || r.caption.slice(0, 120)}</span>
                  <span className="rs-meta">@{r.handle} · {fmt(r.views)} views · {day(r.postedAt)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </Glass>

      {open && <ReelDrawer reel={open} onBoard={saved.has(open.permalink)} onClose={() => setOpen(null)} onChanged={() => router.refresh()} />}
    </div>
  );
}

function ReelDrawer({ reel, onBoard, onClose, onChanged }: { reel: Reel; onBoard: boolean; onClose: () => void; onChanged: () => void }) {
  const { toast } = useToast();
  const [goal, setGoal] = useState<Goal>('middle');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (action: 'save' | 'watch' | 'hide', done: string) => {
    setBusy(true);
    setError(null);
    const res = await send('/api/research', 'POST', { action, permalink: reel.permalink, title: (reel.hook || reel.caption || `@${reel.handle} reel`).slice(0, 120), goal });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast({ text: done, tone: 'ok' });
    onChanged();
    if (action === 'hide') onClose();
  };
  const w = reel.watch;
  const watched = w?.status === 'done' ? (w.result as Record<string, unknown>) : null;
  const rows: [string, string | null][] = [
    ['Hook', reel.hook], ['Why it stops the scroll', reel.hookWhy], ['Format', reel.format], ['Structure', reel.structure], ['Angle', reel.angle], ['CTA', reel.cta],
  ];
  const recreate = watched?.recreate as { must_match?: string[]; cheaper_route_that_still_works?: string } | undefined;
  return (
    <Drawer open onClose={onClose} title={`@${reel.handle} · ${reel.multiple.toFixed(1)}x`}>
      <div className="cx-wide">
        <GlassLabel>{`${fmt(reel.views)} views · ${fmt(reel.likes)} likes · ${fmt(reel.comments)} comments · ${day(reel.postedAt)}`}</GlassLabel>
        {reel.lowEngagement && <p className="cx-cap">Few likes and comments for its views: the views may be paid or pushed.</p>}
        <div className="rs-actions">
          <GSegmented<Goal> label="Funnel" value={goal} onChange={setGoal} options={[{ value: 'top', label: 'Top' }, { value: 'middle', label: 'Middle' }, { value: 'bottom', label: 'Bottom' }]} />
          <GButton variant="ink" busy={busy} disabled={onBoard} disabledReason="Already on the board" onClick={() => void act('save', 'Saved to the board. Gemini is watching it.')}>{onBoard ? 'On the board' : 'Save to the board'}</GButton>
          <GButton href={reel.permalink} external>Open on Instagram <ExternalLink size={12} strokeWidth={1.6} aria-hidden /></GButton>
          <GButton onClick={() => void act('hide', 'Hidden')} disabled={busy}>Not for me</GButton>
        </div>
        {error && <GErrorLine align="left">{error}</GErrorLine>}

        <h3 className="pl-g-h">Breakdown</h3>
        <dl className="cx-dl">
          {rows.filter(([, v]) => v).map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>

        <h3 className="pl-g-h">Gemini’s watch</h3>
        {!w && <p className="cx-cap">Not watched yet. Save it to the board, or <button type="button" className="rs-link" onClick={() => void act('watch', 'Gemini is watching it')}>watch it now</button> (a few cents).</p>}
        {w?.status === 'watching' && <p className="cx-loading">Gemini is watching it. Takes about a minute.</p>}
        {w?.status === 'failed' && <p className="cx-banner">{w.error ?? 'The watch failed.'} <button type="button" className="rs-link" onClick={() => void act('watch', 'Trying again')}>Try again</button></p>}
        {watched && (
          <>
            <p className="cx-prose">{String(watched.summary ?? '')}</p>
            {recreate?.must_match?.length ? (
              <>
                <GlassLabel>To recreate it, you must match</GlassLabel>
                <ul className="rs-list">{recreate.must_match.map((m) => <li key={m}>{m}</li>)}</ul>
              </>
            ) : null}
            {recreate?.cheaper_route_that_still_works && (
              <>
                <GlassLabel>Cheaper route that still works</GlassLabel>
                <p className="cx-prose">{recreate.cheaper_route_that_still_works}</p>
              </>
            )}
            {Array.isArray(watched.timeline) && (
              <>
                <GlassLabel>Shot by shot</GlassLabel>
                <ol className="rs-shots">
                  {(watched.timeline as { start?: number; end?: number; shot?: string; on_screen_text?: string; what_you_see?: string }[]).map((s, i) => (
                    <li key={i}>
                      <span className="rs-time">{s.start ?? 0}s–{s.end ?? ''}s</span>
                      <span>{s.what_you_see}{s.on_screen_text ? ` · “${s.on_screen_text}”` : ''}</span>
                      {s.shot && <GTag size="xs" tone="outline">{s.shot}</GTag>}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </>
        )}

        <h3 className="pl-g-h">Transcript</h3>
        <p className="cx-prose">{reel.transcript || 'No transcript.'}</p>
        {reel.caption && (
          <>
            <h3 className="pl-g-h">Caption</h3>
            <p className="cx-prose">{reel.caption}</p>
          </>
        )}
      </div>
    </Drawer>
  );
}
