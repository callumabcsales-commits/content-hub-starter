import { startJob } from '@/lib/jobs';
import { HANDLE_RE, readBreakdown } from '@/lib/research';
import { body, fail, ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const handleOf = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/^@/, '').toLowerCase() : '');

/** GET ?handle=x: one creator's breakdown. POST { handle }: run it (Gemini watches ~40 posts, Claude writes the strategy). */
export async function GET(req: Request) {
  const handle = handleOf(new URL(req.url).searchParams.get('handle'));
  if (!HANDLE_RE.test(handle)) return fail('Bad handle.');
  return ok({ breakdown: readBreakdown(handle) });
}

export async function POST(req: Request) {
  const handle = handleOf((await body(req))?.handle);
  if (!HANDLE_RE.test(handle)) return fail('Bad handle.');
  const r = startJob('breakdown', [handle]);
  return r.started ? ok({ started: true }, 202) : fail(r.reason ?? 'Could not start.', 409);
}
