'use client';

/**
 * The board: one card per piece of content, moved through the stages in content.config.json by drag and
 * drop or the arrow buttons. A card opens a drawer with its source reel (or your idea) on the left and the
 * script on the right: write it yourself, or press Write my script and Claude writes it (script-reel skill).
 */
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { GButton, GDialog, GEmpty, GErrorLine, GField, GInput, GSegmented, GTag, GTextarea, GToggle, useToast } from '@/components/g';
import { Drawer, Glass, GlassLabel, StatCards } from '@/components/hq';
import { PageHero } from '@/components/shell/PageHero';
import {
  columns, DROPPED, GOAL_LABEL, SOURCE_LABEL, stageLabel, stepStage,
  type BoardData, type Card, type CardReel, type Goal, type ScriptMode, type Stage,
} from '@/lib/board';
import './content.css';
import './board.css';

const HERO_SUB = 'Every piece of content, from the first idea to posted.';

type Res<T> = { ok: true; data: T } | { ok: false; error: string };
async function send<T>(url: string, method: 'GET' | 'POST' | 'PATCH', body?: unknown): Promise<Res<T>> {
  try {
    const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) return { ok: false, error: json.error ?? `The app answered ${res.status}.` };
    return { ok: true, data: json as T };
  } catch (e) {
    return { ok: false, error: `Could not reach the app: ${(e as Error).message}` };
  }
}

const setUrl = (id: number | null) => window.history.replaceState(null, '', id ? `/pipeline?card=${id}` : '/pipeline');

export function Board({ initial, error: loadError, openCard = null }: { initial: BoardData | null; error?: string; openCard?: number | null }) {
  const { toast } = useToast();
  const [cards, setCards] = useState<Card[]>(initial?.cards ?? []);
  const [reels, setReels] = useState<Record<string, CardReel>>(initial?.reels ?? {});
  const [openId, setOpenId] = useState<number | null>(openCard);
  const [adding, setAdding] = useState(false);
  const [showDropped, setShowDropped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const closeCard = useCallback(() => {
    setOpenId(null);
    setUrl(null);
  }, []);

  if (!initial) {
    return (
      <div className="cx-hq">
        <PageHero title="Board" subtitle={HERO_SUB} />
        <Glass><GEmpty inline title="The board could not load" body={loadError ?? 'Check content.config.json.'} /></Glass>
      </div>
    );
  }
  const stages = initial.stages;

  const put = (c: Card) => setCards((list) => [c, ...list.filter((x) => x.id !== c.id)]);
  const refresh = async () => {
    const res = await send<BoardData>('/api/pipeline', 'GET');
    if (res.ok) {
      setCards(res.data.cards);
      setReels(res.data.reels);
    }
  };
  const patch = async (card: Card, body: Partial<Pick<Card, 'stage' | 'script' | 'title' | 'note' | 'goal' | 'scriptMode'>>) => {
    setError(null);
    const res = await send<{ card: Card }>(`/api/pipeline/${card.id}`, 'PATCH', body);
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    put(res.data.card);
    return true;
  };
  const move = (card: Card, to: string) => {
    if (card.stage === to) return;
    void patch(card, { stage: to }).then((ok) => ok && toast({ text: `Moved to ${stageLabel(stages, to)}`, tone: 'ok' }));
  };
  const open = (id: number) => {
    setOpenId(id);
    setUrl(id);
  };

  const { board, dropped, orphans } = columns(stages, cards, showDropped);
  const opened = openId != null ? (cards.find((c) => c.id === openId) ?? null) : null;
  const live = cards.filter((c) => c.stage !== DROPPED).length;
  // The stat cards: the first three stages and the last one (where finished content lands).
  const statStages = stages.length <= 4 ? stages : [...stages.slice(0, 3), stages[stages.length - 1]];

  const onDrop = (e: DragEvent, to: string) => {
    e.preventDefault();
    setOver(null);
    const card = cards.find((c) => c.id === Number(e.dataTransfer.getData('text/plain')));
    if (card) move(card, to);
  };

  return (
    <div className="cx-hq pl-g">
      <PageHero title="Board" subtitle={HERO_SUB} />
      <StatCards items={statStages.map((s) => ({ label: s.label, value: board[s.id].length, sub: s.hint || undefined }))} />
      <Glass size="stage" className="pl-g-stage">
        <div className="cx-head">
          <div>
            <h2 className="cx-title serif">The board</h2>
            <p className="cx-cap">{live} card{live === 1 ? '' : 's'} in play. Drag a card, or use its arrows, to move it on.</p>
          </div>
          <div className="cx-actions">
            {dropped > 0 && <GToggle checked={showDropped} onCheckedChange={setShowDropped}>Show dropped ({dropped})</GToggle>}
            <GButton variant="ink" onClick={() => setAdding(true)}>Add idea</GButton>
          </div>
        </div>
        {error && <GErrorLine align="left">{error}</GErrorLine>}
        <div className="pl-g-board" role="list" aria-label="Board columns" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(170px, 1fr))` }}>
          {stages.map((stage, i) => (
            <section
              key={stage.id}
              role="listitem"
              aria-label={stage.label}
              className="pl-g-col"
              data-over={over === stage.id || undefined}
              onDragOver={(e) => {
                e.preventDefault();
                if (over !== stage.id) setOver(stage.id);
              }}
              onDragLeave={() => setOver((o) => (o === stage.id ? null : o))}
              onDrop={(e) => onDrop(e, stage.id)}
            >
              <header className="pl-g-colhead">
                <span className="pl-g-coltitle">{stage.label}</span>
                <span className="pl-g-count">{board[stage.id].length}</span>
              </header>
              {board[stage.id].length === 0 ? (
                <p className="pl-g-none">{i === 0 ? 'Save a reel in Research, or add your own idea.' : 'Nothing here yet.'}</p>
              ) : (
                board[stage.id].map((c) => (
                  <CardTile key={c.id} card={c} stages={stages} orphan={orphans.has(c.id)} reel={c.permalink ? reels[c.permalink] : undefined} onOpen={() => open(c.id)} onMove={(to) => move(c, to)} />
                ))
              )}
            </section>
          ))}
        </div>
      </Glass>

      {opened && (
        <CardSheet
          key={opened.id}
          card={opened}
          stages={stages}
          reel={opened.permalink ? reels[opened.permalink] : undefined}
          onClose={closeCard}
          onSaved={put}
          onPatch={(b) => patch(opened, b)}
          onMove={(to) => move(opened, to)}
        />
      )}
      {adding && (
        <AddIdea
          onClose={() => setAdding(false)}
          onAdded={(c) => {
            setAdding(false);
            put(c);
            void refresh();
            toast({ text: `Added to ${stages[0].label}`, tone: 'ok' });
          }}
        />
      )}
    </div>
  );
}

function CardTile({ card, stages, orphan, reel, onOpen, onMove }: { card: Card; stages: Stage[]; orphan: boolean; reel?: CardReel; onOpen: () => void; onMove: (to: string) => void }) {
  const back = stepStage(stages, card.stage, -1);
  const next = stepStage(stages, card.stage, 1);
  const isDropped = card.stage === DROPPED;
  return (
    <article
      className="pl-g-card"
      draggable={!isDropped}
      data-dropped={isDropped || undefined}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', String(card.id));
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      {reel?.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="pl-g-thumb" src={reel.thumb} alt="" loading="lazy" />
      ) : (
        <span className="pl-g-source" data-source={card.source}>{SOURCE_LABEL[card.source]}</span>
      )}
      <div className="pl-g-body">
        <a
          className="pl-g-title"
          href={`/pipeline?card=${card.id}`}
          onClick={(e) => {
            e.preventDefault();
            onOpen();
          }}
        >
          {card.title}
        </a>
        {reel && <span className="pl-g-meta">@{reel.handle} · {reel.multiple.toFixed(1)}x</span>}
        <span className="pl-g-tags">
          <GTag size="xs" tone="outline">{GOAL_LABEL[card.goal ?? 'middle']}</GTag>
          {card.script && <GTag size="xs">Has a script</GTag>}
          {isDropped && <GTag size="xs" tone="warn">Dropped</GTag>}
          {orphan && <GTag size="xs" tone="warn">{`Stage "${card.stage}" is gone`}</GTag>}
        </span>
        {!isDropped && (
          <span className="pl-g-moves">
            <GButton variant="icon" size="sm" aria-label={back ? `Move to ${back.label}` : 'Already in the first column'} disabled={!back} disabledReason="Already in the first column" onClick={() => back && onMove(back.id)}>
              <ChevronLeft size={14} strokeWidth={1.6} />
            </GButton>
            <GButton variant="icon" size="sm" aria-label={next ? `Move to ${next.label}` : 'Already in the last column'} disabled={!next} disabledReason="Already in the last column" onClick={() => next && onMove(next.id)}>
              <ChevronRight size={14} strokeWidth={1.6} />
            </GButton>
          </span>
        )}
      </div>
    </article>
  );
}

const GOAL_OPTIONS = [
  { value: 'top', label: 'Top', title: 'Reach: relatable, broad, made for people who don’t know you yet' },
  { value: 'middle', label: 'Middle', title: 'Trust: teaches and shows, for people already into the topic' },
  { value: 'bottom', label: 'Bottom', title: 'Action: speaks to your buyer, one clear call to action' },
] as const;
const MODE_OPTIONS = [
  { value: 'idea', label: 'Script my idea', title: 'Your idea leads; a linked reel is only a reference' },
  { value: 'remake', label: 'Remake this reel', title: 'Your version of the saved reel: its idea and moves, your words' },
] as const;

function AddIdea({ onClose, onAdded }: { onClose: () => void; onAdded: (c: Card) => void }) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [goal, setGoal] = useState<Goal>('middle');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <GDialog
      open
      onClose={onClose}
      title="Add your own idea"
      confirmLabel="Add to the board"
      busy={busy}
      confirmDisabledReason={title.trim() ? undefined : 'Give it a title first'}
      onConfirm={async () => {
        setBusy(true);
        setError(null);
        const res = await send<{ card: Card }>('/api/pipeline', 'POST', { title: title.trim(), source: 'idea', note, goal });
        setBusy(false);
        if (res.ok) onAdded(res.data.card);
        else setError(res.error);
      }}
    >
      <GField label="Title">
        <GInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What is it about?" maxLength={300} />
      </GField>
      <GField label="Notes" hint="Optional. Claude reads these when it writes the script.">
        <GTextarea value={note} onChange={(e) => setNote(e.target.value)} maxLines={8} />
      </GField>
      <GSegmented<Goal> label="Funnel" value={goal} onChange={setGoal} options={[...GOAL_OPTIONS]} />
      {error && <GErrorLine align="left">{error}</GErrorLine>}
    </GDialog>
  );
}

function CardSheet({ card, stages, reel, onClose, onSaved, onPatch, onMove }: {
  card: Card;
  stages: Stage[];
  reel?: CardReel;
  onClose: () => void;
  onSaved: (c: Card) => void;
  onPatch: (b: Partial<Pick<Card, 'stage' | 'script' | 'note' | 'goal' | 'scriptMode'>>) => Promise<boolean>;
  onMove: (to: string) => void;
}) {
  const { toast } = useToast();
  const [script, setScript] = useState(card.script);
  const [note, setNote] = useState(card.note);
  const [saving, setSaving] = useState(false);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scriptDirty = script !== card.script;
  const noteDirty = note !== card.note;
  const dirty = scriptDirty || noteDirty;
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const save = async () => {
    setSaving(true);
    const ok = await onPatch({ ...(scriptDirty ? { script } : {}), ...(noteDirty ? { note } : {}) });
    setSaving(false);
    if (ok) toast({ text: 'Saved', tone: 'ok' });
  };

  // Claude writes in the background (a minute or a few); check the card every 5 s until it is done.
  const watch = (done: string) => {
    setWriting(true);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(async () => {
      const res = await send<{ running: boolean; error: string | null; card: Card }>(`/api/pipeline/${card.id}/script`, 'GET');
      if (res.ok && res.data.running) return;
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      setWriting(false);
      if (!res.ok || res.data.error) {
        setError(res.ok ? res.data.error : res.error);
        return;
      }
      setScript(res.data.card.script);
      onSaved(res.data.card);
      toast({ text: done, tone: 'ok' });
    }, 5000);
  };
  const write = async (withNotes = false) => {
    setError(null);
    if (noteDirty && !(await onPatch({ note }))) return;
    const res = await send(`/api/pipeline/${card.id}/script`, 'POST', { withNotes });
    if (!res.ok) setError(res.error);
    else watch(card.script ? 'Script rewritten' : 'Script written');
  };
  useEffect(() => {
    void send<{ running: boolean }>(`/api/pipeline/${card.id}/script`, 'GET').then((res) => res.ok && res.data.running && watch('Script written'));
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id]);

  const next = stepStage(stages, card.stage, 1);
  return (
    <Drawer open onClose={onClose} title={card.title}>
      <div className="cx-wide pl-g-drawer">
        <GlassLabel>{`${SOURCE_LABEL[card.source]} · ${stageLabel(stages, card.stage)}`}</GlassLabel>
        <div className="pl-g-detail">
          <div className="pl-g-src">
            {reel ? <ReelSource reel={reel} /> : card.permalink ? <GEmpty inline title="This reel is not in the research any more" body={card.permalink} /> : null}
            <h3 className="pl-g-h">Your notes</h3>
            <GTextarea aria-label="Your notes" value={note} onChange={(e) => setNote(e.target.value)} maxLines={12} rows={5} disabled={writing} placeholder="The points you want to make, your story, your numbers. Then press Script it with my notes." />
          </div>
          <div className="pl-g-script">
            <div className="pl-g-scripthead">
              <h3 className="pl-g-h">Script</h3>
              <div className="pl-g-scriptbtns">
                <GButton size="sm" onClick={() => void write(true)} disabled={writing || saving || !note.trim()} disabledReason={note.trim() ? undefined : 'Add your notes first'}>Script it with my notes</GButton>
                <GButton variant={card.script ? 'default' : 'ink'} size="sm" onClick={() => void write()} busy={writing} disabled={writing || saving}>{card.script ? 'Rewrite' : 'Write my script'}</GButton>
              </div>
            </div>
            <GSegmented<Goal> label="Funnel" value={card.goal ?? 'middle'} onChange={(goal) => void onPatch({ goal })} options={[...GOAL_OPTIONS]} />
            <GSegmented<ScriptMode> label="Script" value={card.scriptMode} onChange={(scriptMode) => void onPatch({ scriptMode })} options={card.permalink ? [...MODE_OPTIONS] : MODE_OPTIONS.filter((o) => o.value === 'idea')} />
            {writing && <p className="cx-loading" role="status">Claude is writing it with the script-reel skill. This takes a minute or a few. You can close this; the script lands on the card.</p>}
            {error && <GErrorLine align="left">{error}</GErrorLine>}
            <GTextarea aria-label="Script" value={script} onChange={(e) => setScript(e.target.value)} maxLines={30} rows={14} disabled={writing} placeholder="Write it yourself, or press Write my script." />
            {dirty && <p className="pl-g-cap">Not saved yet.</p>}
          </div>
        </div>
        <div className="cx-drawer-foot">
          {card.stage === DROPPED ? (
            <GButton onClick={() => void onPatch({ stage: stages[0].id })}>Put back on the board</GButton>
          ) : (
            <GButton onClick={() => void onPatch({ stage: DROPPED })} disabled={writing}>Drop this card</GButton>
          )}
          {next && card.stage !== DROPPED && <GButton onClick={() => onMove(next.id)} disabled={writing}>Move to {next.label}</GButton>}
          <GButton variant="ink" onClick={() => void save()} busy={saving} disabled={!dirty || writing} disabledReason={dirty ? undefined : 'No changes to save'}>Save</GButton>
        </div>
      </div>
    </Drawer>
  );
}

function ReelSource({ reel }: { reel: CardReel }) {
  const rows: [string, string | null][] = [
    ['Hook', reel.hook], ['Why it works', reel.hookWhy], ['Format', reel.format], ['Structure', reel.structure], ['Angle', reel.angle], ['CTA', reel.cta],
  ];
  return (
    <>
      <div className="pl-g-reel">
        {reel.thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="pl-g-reelthumb" src={reel.thumb} alt="" />
        )}
        <div className="pl-g-reelmeta">
          <span className="pl-g-big">{reel.multiple.toFixed(1)}x</span>
          <span className="pl-g-cap">their usual views · @{reel.handle}</span>
          <GButton size="sm" href={reel.permalink} external>
            Open on Instagram <ExternalLink size={12} strokeWidth={1.6} aria-hidden />
          </GButton>
        </div>
      </div>
      <h3 className="pl-g-h">Breakdown</h3>
      <dl className="pl-g-bd">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3 className="pl-g-h">Transcript</h3>
      <p className="pl-g-text">{reel.transcript || 'No transcript.'}</p>
    </>
  );
}
