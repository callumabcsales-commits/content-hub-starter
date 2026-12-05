import { CONNECTIONS } from '@/lib/connections';
import { checkAll } from '@/lib/connections/status';
import { writeEnvKey } from '@/lib/env';
import { body, fail, ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** GET: every connection, checked live. POST { name, value }: save one key to .env.local (an empty value removes it). */
export async function GET() {
  return ok({ connections: await checkAll() });
}

export async function POST(req: Request) {
  const b = await body(req);
  const name = String(b?.name ?? '');
  const known = CONNECTIONS.some((c) => c.keys.some((k) => k.name === name));
  if (!known) return fail('That key is not one any connection uses. Add the connection first (see lib/connections).');
  try {
    writeEnvKey(name, String(b?.value ?? ''));
  } catch (e) {
    return fail((e as Error).message);
  }
  return ok({ connections: await checkAll() });
}
