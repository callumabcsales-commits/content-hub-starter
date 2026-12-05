import { Board } from '@/components/board/Board';
import { readBoard } from '@/lib/pipeline';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** /pipeline: the content board. ?card=12 opens a card. */
export default function PipelinePage({ searchParams = {} }: { searchParams?: { card?: string } }) {
  const card = Number(searchParams.card);
  try {
    return <Board initial={readBoard()} openCard={Number.isInteger(card) && card > 0 ? card : null} />;
  } catch (e) {
    return <Board initial={null} error={(e as Error).message} />;
  }
}
