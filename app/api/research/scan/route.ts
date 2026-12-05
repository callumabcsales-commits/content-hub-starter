import { lastRun, startJob } from '@/lib/jobs';
import { readHandles } from '@/lib/research';
import { fail, ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** GET: the latest scan. POST: start a scan of every creator in creators.txt (Apify cost: see README). */
export async function GET() {
  return ok({ run: lastRun('scan') });
}

export async function POST() {
  if (readHandles().length === 0) return fail('Add at least one creator first.');
  const r = startJob('scan');
  return r.started ? ok({ run: lastRun('scan') }, 202) : fail(r.reason ?? 'Could not start.', 409);
}
