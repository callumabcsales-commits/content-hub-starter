import { Playbook } from '@/components/playbook/Playbook';
import { readPlaybook } from '@/lib/playbook';
import { readReels } from '@/lib/research';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function PlaybookPage() {
  const { playbook, reports } = readPlaybook();
  return <Playbook playbook={playbook} reports={reports} reels={readReels().length} />;
}
