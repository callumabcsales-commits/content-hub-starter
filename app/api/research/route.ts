import { z } from 'zod';
import { startJob } from '@/lib/jobs';
import { addCard } from '@/lib/pipeline';
import { reelExists, readResearch, setHidden } from '@/lib/research';
import { body, fail, failFrom, ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const Action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), permalink: z.string().min(1).max(500), title: z.string().trim().min(1).max(300), goal: z.enum(['top', 'middle', 'bottom']).optional() }),
  z.object({ action: z.literal('watch'), permalink: z.string().min(1).max(500) }),
  z.object({ action: z.literal('hide'), permalink: z.string().min(1).max(500) }),
  z.object({ action: z.literal('unhide'), permalink: z.string().min(1).max(500) }),
]);

/**
 * GET: the research. POST:
 *  save   adds the reel to the board's first column and has Gemini watch it (a few cents)
 *  watch  has Gemini watch it again
 *  hide / unhide  takes it off the list (Not for me) or brings it back
 */
export async function GET() {
  return ok({ data: readResearch() });
}

export async function POST(req: Request) {
  try {
    const a = Action.parse(await body(req));
    if (!reelExists(a.permalink)) return fail('That reel is not in the research.');
    if (a.action === 'hide' || a.action === 'unhide') {
      setHidden(a.permalink, a.action === 'hide');
      return ok();
    }
    const card = a.action === 'save' ? addCard({ title: a.title, permalink: a.permalink, source: 'research', goal: a.goal ?? null }) : null;
    const watch = startJob('watch', [a.permalink]);
    return ok({ card, watching: watch.started, note: watch.reason ?? null });
  } catch (e) {
    return failFrom(e);
  }
}
