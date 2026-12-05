import { Connections } from '@/components/connections/Connections';
import { checkAll } from '@/lib/connections/status';
import { recentRuns } from '@/lib/jobs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function ConnectionsPage() {
  return <Connections initial={await checkAll()} runs={recentRuns(12)} />;
}
