import { Research } from '@/components/research/Research';
import { readConfig } from '@/lib/config';
import { lastRun } from '@/lib/jobs';
import { listCards } from '@/lib/pipeline';
import { readResearch } from '@/lib/research';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function ResearchPage() {
  const saved = listCards().map((c) => c.permalink).filter((p): p is string => Boolean(p));
  return <Research data={readResearch()} scan={lastRun('scan')} savedOnBoard={saved} multiple={readConfig().research.outlierMultiple} />;
}
