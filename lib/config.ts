import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { ROOT } from '@/lib/paths';

/**
 * content.config.json: everything that makes the hub yours. Read on every page load, so an edit shows
 * on the next refresh with no restart. Change it by hand or ask Claude ("add a Thumbnail stage after Edited").
 */
const StageSchema = z.object({
  /** Stable id stored on each card. Lowercase letters, digits and dashes. Don't rename it once cards use it. */
  id: z.string().regex(/^[a-z0-9-]{1,30}$/, 'A stage id is up to 30 lowercase letters, digits or dashes'),
  /** What the column is called. Safe to change any time. */
  label: z.string().min(1).max(40),
  /** One line under the stage's count: what a card in this stage is waiting on. */
  hint: z.string().max(120).default(''),
});
export type StageDef = z.infer<typeof StageSchema>;

const ConfigSchema = z.object({
  /** Shown top left. */
  name: z.string().min(1).max(40).default('Content Hub'),
  /** The board's columns, left to right. Cards move through them in this order. */
  stages: z.array(StageSchema).min(2).max(10),
  /** Words your comment automation answers to (e.g. GUIDE). Scripts only use these as a comment CTA. */
  commentWords: z.array(z.string().min(1).max(30)).default([]),
  research: z
    .object({
      /** A reel counts as an outlier at this many times the creator's usual views. */
      outlierMultiple: z.number().min(1.2).max(20).default(2),
      /** How many of each creator's latest posts the scan pulls. More = better baseline, more Apify cost. */
      postsPerCreator: z.number().int().min(10).max(200).default(40),
    })
    .default({}),
});
export type HubConfig = z.infer<typeof ConfigSchema>;

export class ConfigError extends Error {}

export function readConfig(): HubConfig {
  const file = path.join(ROOT, 'content.config.json');
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new ConfigError(`content.config.json could not be read: ${(e as Error).message}`);
  }
  const parsed = ConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new ConfigError(`content.config.json: ${i.path.join('.')}: ${i.message}`);
  }
  const ids = parsed.data.stages.map((s) => s.id);
  const dup = ids.find((id, n) => ids.indexOf(id) !== n);
  if (dup) throw new ConfigError(`content.config.json: the stage id "${dup}" is used twice`);
  return parsed.data;
}
