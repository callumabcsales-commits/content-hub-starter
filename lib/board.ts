/**
 * The board's shape, shared by the server and the browser (no node imports here).
 * Columns come from content.config.json; a card whose stage was removed from the config shows in the
 * first column, flagged, so nothing is ever lost.
 */
export const GOALS = ['top', 'middle', 'bottom'] as const;
export type Goal = (typeof GOALS)[number];
export const SCRIPT_MODES = ['idea', 'remake'] as const;
export type ScriptMode = (typeof SCRIPT_MODES)[number];
export const SOURCES = ['research', 'idea'] as const;
export type CardSource = (typeof SOURCES)[number];
export const DROPPED = 'dropped';

export type Stage = { id: string; label: string; hint: string };

export type Card = {
  id: number;
  /** the outlier reel it came from, or null for your own idea */
  permalink: string | null;
  title: string;
  source: CardSource;
  note: string;
  /** a stage id from content.config.json, or 'dropped' */
  stage: string;
  script: string;
  /** top = reach, middle = trust, bottom = action; null reads as middle */
  goal: Goal | null;
  scriptMode: ScriptMode;
  postedUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

/** What a card shows of the reel it came from. */
export type CardReel = {
  permalink: string;
  handle: string;
  multiple: number;
  thumb: string | null;
  caption: string;
  transcript: string;
  hook: string;
  hookWhy: string | null;
  format: string | null;
  structure: string | null;
  angle: string | null;
  cta: string | null;
};

export type BoardData = { stages: Stage[]; cards: Card[]; reels: Record<string, CardReel> };

export const GOAL_LABEL: Record<Goal, string> = { top: 'Top', middle: 'Middle', bottom: 'Bottom' };
export const SOURCE_LABEL: Record<CardSource, string> = { research: 'Research', idea: 'Idea' };

export function stageLabel(stages: Stage[], id: string): string {
  if (id === DROPPED) return 'Dropped';
  return stages.find((s) => s.id === id)?.label ?? id;
}

/** The stage left (-1) or right (+1) of this one; null at either end or for a dropped card. */
export function stepStage(stages: Stage[], id: string, dir: -1 | 1): Stage | null {
  const i = stages.findIndex((s) => s.id === id);
  if (i < 0) return dir === 1 ? (stages[1] ?? null) : null;
  return stages[i + dir] ?? null;
}

/** Cards per column. A card in a stage that no longer exists lands in the first column (flagged by `orphan`). */
export function columns(stages: Stage[], cards: Card[], showDropped = false) {
  const board: Record<string, Card[]> = Object.fromEntries(stages.map((s) => [s.id, [] as Card[]]));
  const orphans = new Set<number>();
  let dropped = 0;
  for (const c of cards) {
    if (c.stage === DROPPED) {
      dropped++;
      if (showDropped) board[stages[0].id].push(c);
    } else if (board[c.stage]) board[c.stage].push(c);
    else {
      orphans.add(c.id);
      board[stages[0].id].push(c);
    }
  }
  return { board, dropped, orphans };
}
