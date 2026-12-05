import { z } from 'zod';
import { readConfig } from '@/lib/config';
import { nowIso, withDb, type Row } from '@/lib/db';
import { DROPPED, GOALS, SCRIPT_MODES, SOURCES, type BoardData, type Card, type CardReel, type CardSource } from '@/lib/board';
import { readReels } from '@/lib/research';

/** The content board: one card per piece of content, stored in data/research.db. Cards are never deleted; dropping one hides it. */

export class PipelineError extends Error {}

function toCard(r: Row): Card {
  const source: CardSource = (SOURCES as readonly string[]).includes(String(r.source)) ? (r.source as CardSource) : 'idea';
  const permalink = r.permalink == null ? null : String(r.permalink);
  return {
    id: Number(r.id),
    permalink,
    title: String(r.title),
    source,
    note: String(r.note ?? ''),
    stage: String(r.stage),
    script: String(r.script ?? ''),
    goal: (GOALS as readonly string[]).includes(String(r.goal)) ? (r.goal as Card['goal']) : null,
    scriptMode: (SCRIPT_MODES as readonly string[]).includes(String(r.script_mode))
      ? (r.script_mode as Card['scriptMode'])
      : source === 'research' && permalink ? 'remake' : 'idea',
    postedUrl: r.posted_url == null ? null : String(r.posted_url),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function listCards(): Card[] {
  return withDb((db) => (db.prepare('select * from pipeline order by updated_at desc, id desc').all() as Row[]).map(toCard));
}

export function getCard(id: number): Card | null {
  return withDb((db) => {
    const r = db.prepare('select * from pipeline where id = ?').get(id) as Row | undefined;
    return r ? toCard(r) : null;
  });
}

const stageIds = () => readConfig().stages.map((s) => s.id);

export const NewCardSchema = z.object({
  title: z.string().trim().min(1).max(300),
  permalink: z.string().trim().min(1).max(500).nullable().optional(),
  source: z.enum(SOURCES).default('idea'),
  note: z.string().max(20000).optional(),
  goal: z.enum(GOALS).nullable().optional(),
});

/** Add a card to the first column. Saving the same reel twice returns its existing card. */
export function addCard(input: z.input<typeof NewCardSchema>): Card {
  const c = NewCardSchema.parse(input);
  const first = stageIds()[0];
  return withDb((db) => {
    if (c.permalink) {
      const existing = db.prepare('select * from pipeline where permalink = ? and stage != ? order by id desc limit 1').get(c.permalink, DROPPED) as Row | undefined;
      if (existing) return toCard(existing);
    }
    const t = nowIso();
    const mode = c.source === 'research' && c.permalink ? 'remake' : 'idea';
    const id = Number(
      db.prepare('insert into pipeline (permalink, title, source, note, stage, goal, script_mode, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(c.permalink ?? null, c.title, c.source, c.note?.trim() ?? '', first, c.goal ?? null, mode, t, t).lastInsertRowid,
    );
    return toCard(db.prepare('select * from pipeline where id = ?').get(id) as Row);
  });
}

export const CardPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    note: z.string().max(20000),
    stage: z.string().min(1).max(30),
    script: z.string().max(200000),
    goal: z.enum(GOALS).nullable(),
    scriptMode: z.enum(SCRIPT_MODES),
    postedUrl: z.string().url().max(1000).nullable(),
  })
  .partial();
export type CardPatch = z.infer<typeof CardPatchSchema>;

const COLUMNS: Record<keyof CardPatch, string> = {
  title: 'title', note: 'note', stage: 'stage', script: 'script', goal: 'goal', scriptMode: 'script_mode', postedUrl: 'posted_url',
};

/** Change one card. The stage must be one in content.config.json, or 'dropped'. */
export function updateCard(id: number, patch: CardPatch): Card {
  const p = CardPatchSchema.parse(patch);
  if (p.stage && p.stage !== DROPPED && !stageIds().includes(p.stage)) {
    throw new PipelineError(`No stage "${p.stage}". The stages are: ${stageIds().join(', ')}.`);
  }
  const keys = (Object.keys(p) as (keyof CardPatch)[]).filter((k) => p[k] !== undefined);
  return withDb((db) => {
    if (!db.prepare('select 1 from pipeline where id = ?').get(id)) throw new PipelineError('No such card.');
    if (keys.length > 0) {
      const sets = keys.map((k) => `${COLUMNS[k]} = ?`).join(', ');
      db.prepare(`update pipeline set ${sets}, updated_at = ? where id = ?`).run(...keys.map((k) => p[k] ?? null), nowIso(), id);
    }
    return toCard(db.prepare('select * from pipeline where id = ?').get(id) as Row);
  });
}

/** Everything the board page needs: the stages, every card, and the reel behind each research card. */
export function readBoard(): BoardData {
  const cards = listCards();
  const wanted = new Set(cards.map((c) => c.permalink).filter((p): p is string => Boolean(p)));
  const reels: Record<string, CardReel> = {};
  if (wanted.size) {
    for (const r of readReels({ includeHidden: true })) {
      if (!wanted.has(r.permalink)) continue;
      reels[r.permalink] = {
        permalink: r.permalink, handle: r.handle, multiple: r.multiple, thumb: r.thumb, caption: r.caption, transcript: r.transcript,
        hook: r.hook, hookWhy: r.hookWhy, format: r.format, structure: r.structure, angle: r.angle, cta: r.cta,
      };
    }
  }
  return { stages: readConfig().stages, cards, reels };
}
