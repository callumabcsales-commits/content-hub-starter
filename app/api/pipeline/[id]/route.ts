import { PipelineError, updateCard } from '@/lib/pipeline';
import { body, fail, failFrom, ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * PATCH { stage?, title?, note?, script?, goal?, scriptMode?, postedUrl? }: change one card.
 * Other tools can move cards too, e.g. your editing setup when a video is done:
 *   curl -X PATCH localhost:4300/api/pipeline/12 -H 'content-type: application/json' -d '{"stage":"edited"}'
 */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id < 1) return fail('Bad card id.');
  try {
    return ok({ card: updateCard(id, (await body(req)) ?? {}) });
  } catch (e) {
    return failFrom(e, [PipelineError]);
  }
}
