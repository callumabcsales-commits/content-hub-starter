import { addCard, readBoard } from '@/lib/pipeline';
import { body, failFrom, ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** GET: the stages, every card and their reels. POST { title, note?, goal?, permalink?, source? }: add a card to the first column. */
export async function GET() {
  try {
    return ok({ ...readBoard() });
  } catch (e) {
    return failFrom(e);
  }
}

export async function POST(req: Request) {
  try {
    return ok({ card: addCard(((await body(req)) ?? {}) as never) }, 201);
  } catch (e) {
    return failFrom(e);
  }
}
