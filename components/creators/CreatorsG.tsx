'use client';
/**
 * Creators (`/creators`). The list: one card per creator Research watches, with their strategy in
 * a line and how their posts split across the funnel. `?h=handle`: that creator's page, laid out to read
 * fast: strategy, who they sell to, what they sell, the three funnel stages, what to take from it.
 * Analyse runs research/creator_breakdown.py (well under $1 of Gemini and Apify, about 10 minutes); the page re-reads itself while one runs.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Breakdown, BreakdownStatus, Creator as OutlierCreator, Research as OutlierData } from '@/lib/research';
import { fmtCount, fmtDayMonth } from '@/lib/format';
import '@/components/board/content.css';
import { Drawer, Glass, StatCards, type StatItem } from '@/components/hq';
import { PageHero } from '@/components/shell/PageHero';
import './creators.css';

type Stage = { share?: number; posts?: number; median_views?: number | null; what_it_is?: string; works?: string[] | string; pattern?: string; best?: string[] };
export type Strategy = {
  one_line?: string;
  who_they_sell_to?: string;
  who_detail?: string[] | string;
  what_they_sell?: string[] | string;
  money_mostly_from?: string;
  funnel?: Partial<Record<StageKey, Stage>>;
  how_the_stages_connect?: string;
  cadence?: string;
  hooks_that_work?: string[];
  formats_that_work?: string[];
  what_flops?: string[];
  steal_for_you?: string[];
  dont_copy?: string[];
  re_judged?: { permalink?: string; was?: string; now?: string; why?: string }[];
};
type StageKey = 'top' | 'middle' | 'bottom';

const STAGES: { k: StageKey; label: string; sub: string }[] = [
  { k: 'top', label: 'Top of funnel', sub: 'Reach' },
  { k: 'middle', label: 'Middle of funnel', sub: 'People into the niche' },
  { k: 'bottom', label: 'Bottom of funnel', sub: 'The buyer' },
];
const HERO_SUB = 'How the creators you study turn attention into customers.';
const n = (v: number | null | undefined) => (v == null ? 'n/a' : fmtCount(v));
const pct = (v: number | undefined) => `${Math.round((v ?? 0) * 100)}%`;
const code = (u: string) => u.replace(/\/+$/, '').split('/').pop() ?? u;
/** Older breakdowns hold paragraphs where newer ones hold bullet lists: show either. */
const bullets = (v: string[] | string | undefined | null): string[] => (Array.isArray(v) ? v.filter(Boolean) : v ? [v] : []);

async function analyse(handle: string): Promise<string | null> {
  const res = await fetch('/api/research/breakdown', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handle }) }).catch(() => null);
  const out = await res?.json().catch(() => ({}));
  return res?.ok && out?.ok ? null : (out?.error ?? 'The app could not be reached');
}

/** Re-read the page every 15 seconds while a breakdown runs. */
function useRefreshWhile(on: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => router.refresh(), 15_000);
    return () => window.clearInterval(t);
  }, [on, router]);
}

export function CreatorsG({ data, reason, handle, breakdown }: { data: OutlierData | null; reason: string | null; handle: string | null; breakdown: Breakdown | null }) {
  if (!data) {
    return (
      <div className="cx-hq cr-g">
        <PageHero title="Creators" subtitle={HERO_SUB} />
        <Glass pad={24}><p className="cr-note">{reason}</p></Glass>
      </div>
    );
  }
  const creator = handle ? data.creators.find((c) => c.handle === handle) ?? null : null;
  return handle ? <CreatorPage handle={handle} creator={creator} b={breakdown} status={data.breakdowns[handle]} /> : <CreatorList data={data} />;
}

function Avatar({ src, size }: { src: string | null | undefined; size: number }) {
  return src ? <img className="cr-avatar" src={src} alt="" width={size} height={size} loading="lazy" /> : <span className="cr-avatar" style={{ width: size, height: size }} aria-hidden />;
}

function AnalyseButton({ handle, label = 'Analyse' }: { handle: string; label?: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <span className="cr-analyse">
      <button
        type="button"
        className="cr-btn"
        disabled={busy}
        onClick={async (e) => {
          e.preventDefault();
          setBusy(true);
          const err = await analyse(handle);
          setBusy(false);
          setMsg(err ? `Didn't start: ${err}` : null);
          router.refresh();
        }}
      >
        {busy ? 'Starting…' : label}
      </button>
      {msg && <small role="status">{msg}</small>}
    </span>
  );
}

/** The funnel split as one bar: top, middle, bottom shares. */
function FunnelBar({ s }: { s: Strategy | null }) {
  if (!s?.funnel) return null;
  return (
    <div className="cr-bar" role="img" aria-label={STAGES.map((x) => `${x.label} ${pct(s.funnel?.[x.k]?.share)}`).join(', ')}>
      {STAGES.map((x) => {
        const share = s.funnel?.[x.k]?.share ?? 0;
        return share > 0 ? <span key={x.k} className={`cr-bar-${x.k}`} style={{ flexGrow: share }} title={`${x.label}: ${pct(share)}`} /> : null;
      })}
    </div>
  );
}

function CreatorList({ data }: { data: OutlierData }) {
  const runs = Object.values(data.breakdowns);
  useRefreshWhile(runs.some((r) => r.status === 'running'));
  const [strategies, setStrategies] = useState<Record<string, Strategy | null>>({});
  // The one-line strategy for each analysed creator's card.
  useEffect(() => {
    const done = Object.entries(data.breakdowns).filter(([, b]) => b.status === 'done').map(([h]) => h);
    let live = true;
    void Promise.all(
      done.map((h) =>
        fetch(`/api/research/breakdown?handle=${encodeURIComponent(h)}`, { cache: 'no-store' })
          .then((r) => r.json())
          .then((o) => [h, (o?.breakdown?.result ?? null) as Strategy | null] as const)
          .catch(() => [h, null] as const),
      ),
    ).then((pairs) => live && setStrategies(Object.fromEntries(pairs)));
    return () => {
      live = false;
    };
  }, [data.breakdowns]);

  const known = new Map(data.creators.map((c) => [c.handle, c]));
  const handles = data.watched.length ? data.watched : data.creators.map((c) => c.handle);
  const done = runs.filter((r) => r.status === 'done');
  const last = done.map((r) => r.finishedAt).filter((x): x is string => Boolean(x)).sort().pop();
  const stats: StatItem[] = [
    { label: 'Creators', value: handles.length, sub: 'Watched by Research' },
    { label: 'Analysed', value: done.length, sub: `${handles.length - done.length} not yet` },
    { label: 'Running now', value: runs.filter((r) => r.status === 'running').length, sub: 'About 10 minutes each' },
    { label: 'Last analysed', value: last ? <span className="cx-stat-text">{fmtDayMonth(last)}</span> : null, empty: 'None yet' },
  ];
  // Analysed first, then by followers.
  const order = [...handles].sort((a, b) => Number(data.breakdowns[b]?.status === 'done') - Number(data.breakdowns[a]?.status === 'done') || (known.get(b)?.followers ?? 0) - (known.get(a)?.followers ?? 0));
  return (
    <div className="cx-hq cr-g">
      <PageHero title="Creators" subtitle={HERO_SUB} />
      <StatCards items={stats} />
      <ul className="cr-grid">
        {order.map((h) => (
          <li key={h}>
            <CreatorCard handle={h} c={known.get(h)} b={data.breakdowns[h]} s={strategies[h] ?? null} />
          </li>
        ))}
      </ul>
      <p className="cr-note">Add or remove creators on the Research page. A breakdown costs well under $1 (Apify + Gemini) and takes about 10 minutes.</p>
    </div>
  );
}

function CreatorCard({ handle, c, b, s }: { handle: string; c: OutlierCreator | undefined; b: BreakdownStatus | undefined; s: Strategy | null }) {
  return (
    <Glass pad={20} className="cr-card">
      <Link href={`/creators?h=${encodeURIComponent(handle)}`} className="cr-card-head">
        <Avatar src={c?.avatar} size={40} />
        <span>
          <b>@{handle}</b>
          <small>{n(c?.followers)} followers · usually {n(c?.medianViews == null ? null : Math.round(c.medianViews))} views</small>
        </span>
      </Link>
      {b?.status === 'done' ? (
        <>
          <p className="cr-card-line">{s?.one_line ?? '…'}</p>
          <FunnelBar s={s} />
          {s?.funnel && (
            <p className="cr-card-split">
              {STAGES.map((x) => `${x.sub} ${pct(s.funnel?.[x.k]?.share)}`).join(' · ')}
            </p>
          )}
          <Link href={`/creators?h=${encodeURIComponent(handle)}`} className="cr-link">Open their breakdown →</Link>
        </>
      ) : b?.status === 'running' ? (
        <p className="cr-card-line cr-muted" aria-live="polite">
          Analysing: {b.step ?? 'starting'}{b.posts ? ` (${b.watched ?? 0} of ${b.posts})` : ''}
        </p>
      ) : (
        <>
          <p className="cr-card-line cr-muted">{b?.status === 'failed' ? `Last try failed: ${b.error ?? 'no reason given'}` : 'Not analysed yet.'}</p>
          <AnalyseButton handle={handle} label={b?.status === 'failed' ? 'Try again' : 'Analyse'} />
        </>
      )}
    </Glass>
  );
}

function List({ items, className }: { items: string[]; className?: string }) {
  return items.length ? <ul className={['cr-list', className].filter(Boolean).join(' ')}>{items.map((t, i) => <li key={i}>{t}</li>)}</ul> : null;
}

function CreatorPage({ handle, creator, b, status }: { handle: string; creator: OutlierCreator | null; b: Breakdown | null; status: BreakdownStatus | undefined }) {
  useRefreshWhile(status?.status === 'running');
  const [all, setAll] = useState(false);
  const s = (b?.status === 'done' || (b?.status === 'running' && b.result) ? b.result : null) as Strategy | null;
  const views = new Map((b?.posts ?? []).map((p) => [p.permalink, p.views]));
  const head = (
    <PageHero
      title={`@${handle}`}
      subtitle={
        <>
          {creator?.name && creator.name !== handle ? `${creator.name} · ` : ''}
          {n(creator?.followers ?? b?.followers)} followers · usually {n(creator?.medianViews == null ? null : Math.round(creator.medianViews))} views ·{' '}
          <a href={`https://www.instagram.com/${handle}/`} target="_blank" rel="noopener noreferrer">Instagram ↗</a>
        </>
      }
     
    >
      <Link href="/creators" className="cr-back">← All creators</Link>
    </PageHero>
  );

  if (!s) {
    return (
      <div className="cx-hq cr-g">
        {head}
        <Glass pad={24} className="cr-empty">
          {status?.status === 'running' ? (
            <p aria-live="polite">Analysing: {status.step ?? 'starting'}{status.posts ? ` (${status.watched ?? 0} of ${status.posts} posts watched)` : ''}. Takes about 10 minutes; this page updates by itself.</p>
          ) : (
            <>
              <p>{status?.status === 'failed' ? `The last breakdown failed: ${status.error ?? 'no reason given'}` : `Gemini watches @${handle}'s last 30 posts and tags each one top, middle or bottom of funnel. Then Claude writes how their content turns attention into customers, and what to copy. Well under $1 and about 10 minutes.`}</p>
              <AnalyseButton handle={handle} label={status?.status === 'failed' ? 'Try again' : `Analyse @${handle}`} />
            </>
          )}
        </Glass>
      </div>
    );
  }

  const stats: StatItem[] = [
    ...STAGES.map((x) => {
      const st = s.funnel?.[x.k];
      return { label: x.label, value: pct(st?.share), sub: `${st?.posts ?? 0} posts · median ${n(st?.median_views)} views` };
    }),
    { label: 'Posts read', value: b?.posts.length ?? 0, sub: s.cadence ?? (b?.finishedAt ? `Analysed ${fmtDayMonth(b.finishedAt)}` : undefined) },
  ];

  return (
    <div className="cx-hq cr-g">
      {head}
      <StatCards items={stats} />

      <Glass pad={24} className="cr-strategy">
        <p className="cr-kicker">Their strategy</p>
        <p className="cr-oneline serif">{s.one_line}</p>
        <FunnelBar s={s} />
        <div className="cr-cols">
          <section>
            <h3>Who they sell to</h3>
            {s.who_they_sell_to && <p className="cr-lead">{s.who_they_sell_to}</p>}
            <List items={bullets(s.who_detail)} />
          </section>
          <section>
            <h3>What they sell</h3>
            {s.money_mostly_from && <p className="cr-lead">Money mostly from: {s.money_mostly_from}</p>}
            <List items={bullets(s.what_they_sell)} />
          </section>
        </div>
      </Glass>

      <div className="cr-funnel">
        {STAGES.map((x) => {
          const st = s.funnel?.[x.k] ?? {};
          return (
            <Glass key={x.k} pad={20} className={`cr-stage cr-stage-${x.k}`}>
              <p className="cr-kicker">{x.label}</p>
              <h3>{x.sub}</h3>
              <p className="cr-stage-num">
                <b>{pct(st.share)}</b> of posts · median {n(st.median_views)} views
              </p>
              {st.what_it_is && <p>{st.what_it_is}</p>}
              <List items={bullets(st.works ?? st.pattern)} />
              {(st.best ?? []).length > 0 && (
                <p className="cr-best">
                  Best:{' '}
                  {(st.best ?? []).map((u, i) => (
                    <a key={u} href={u} target="_blank" rel="noopener noreferrer">
                      {i ? ', ' : ''}
                      {n(views.get(u))} views ↗
                    </a>
                  ))}
                </p>
              )}
            </Glass>
          );
        })}
      </div>

      <Glass pad={24} className="cr-take">
        <p className="cr-kicker">What to take from it</p>
        <div className="cr-cols">
          <section>
            <h3>Steal for you</h3>
            <List items={bullets(s.steal_for_you)} className="cr-list-steal" />
          </section>
          <section>
            <h3>Don’t copy</h3>
            <List items={bullets(s.dont_copy)} />
          </section>
        </div>
      </Glass>

      <Glass pad={24} className="cr-how">
        <p className="cr-kicker">How their content works</p>
        <div className="cr-cols cr-cols-3">
          <section>
            <h3>Hooks that work</h3>
            <List items={bullets(s.hooks_that_work)} />
          </section>
          <section>
            <h3>Formats that work</h3>
            <List items={bullets(s.formats_that_work)} />
          </section>
          <section>
            <h3>What flops</h3>
            <List items={bullets(s.what_flops)} />
          </section>
        </div>
        {s.how_the_stages_connect && (
          <p className="cr-connect">
            <b>How the stages connect:</b> {s.how_the_stages_connect}
          </p>
        )}
      </Glass>

      <p className="cr-note">
        Analysed {b?.finishedAt ? fmtDayMonth(b.finishedAt) : ''}. Stage numbers are counted from the posts; the rest is Claude’s read.{' '}
        <button type="button" className="cr-linkbtn" onClick={() => setAll(true)}>See all {b?.posts.length ?? 0} posts</button>
        {status?.status !== 'running' && (
          <>
            {' · '}
            <AnalyseButton handle={handle} label="Run it again" />
          </>
        )}
      </p>

      <Drawer open={all} onClose={() => setAll(false)} title={`@${handle} · every post`} label="Every post">
        <div className="cx-hq cr-g cr-drawer">
          <table className="cr-table">
            <thead>
              <tr>
                <th scope="col">Posted</th>
                <th scope="col">Stage</th>
                <th scope="col" className="is-num">Views</th>
                <th scope="col">What it is</th>
              </tr>
            </thead>
            <tbody>
              {(b?.posts ?? []).map((p) => (
                <tr key={p.permalink}>
                  <td>{p.postedAt ? fmtDayMonth(p.postedAt) : ''}</td>
                  <td>{p.stage ?? '?'}</td>
                  <td className="is-num">{n(p.views)}</td>
                  <td>
                    <a href={p.permalink} target="_blank" rel="noopener noreferrer">{p.summary ?? code(p.permalink)} ↗</a>
                    {p.cta && p.cta !== 'none' && <small> CTA: {p.cta}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Drawer>
    </div>
  );
}
