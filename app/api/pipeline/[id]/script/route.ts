import { getCard } from '@/lib/pipeline';
import { scriptJob, startScript } from '@/lib/script';
import { body, fail, ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** POST { withNotes? }: Claude writes the card's script in the background. GET: is it still writing, and the card. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const b = await body(req);
  const res = startScript(Number(params.id), b?.withNotes === true);
  return res.ok ? ok({}, 202) : fail(res.error, res.status);
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const card = getCard(Number(params.id));
  if (!card) return fail('No such card.', 404);
  const job = scriptJob(card.id);
  return ok({ running: job?.running ?? false, error: job?.error ?? null, card });
}
