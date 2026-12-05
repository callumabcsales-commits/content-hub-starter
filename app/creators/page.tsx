import { CreatorsG } from '@/components/creators/CreatorsG';
import { HANDLE_RE, readBreakdown, readResearch } from '@/lib/research';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** /creators: every creator you watch, and how their content works as a funnel. ?h=handle opens one. */
export default function CreatorsPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const raw = Array.isArray(searchParams.h) ? searchParams.h[0] : searchParams.h;
  const handle = raw && HANDLE_RE.test(raw.toLowerCase()) ? raw.toLowerCase() : null;
  return <CreatorsG data={readResearch()} reason={null} handle={handle} breakdown={handle ? readBreakdown(handle) : null} />;
}
