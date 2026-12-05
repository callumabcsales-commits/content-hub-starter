import { addHandle, readHandles, removeHandle } from '@/lib/research';
import { body, failFrom, ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** GET: the handles in creators.txt. POST { handle } adds one, DELETE { handle } removes one (their reels stay). */
export async function GET() {
  return ok({ handles: readHandles() });
}

async function change(req: Request, fn: (h: string) => string[]) {
  try {
    return ok({ handles: fn(String((await body(req))?.handle ?? '')) });
  } catch (e) {
    return failFrom(e);
  }
}
export const POST = (req: Request) => change(req, addHandle);
export const DELETE = (req: Request) => change(req, removeHandle);
