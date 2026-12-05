'use client';

import { fmtDayMonth } from '@/lib/format';
import { useState } from 'react';
import { GEmpty } from '@/components/g';
import { Drawer, Glass, StatCards } from '@/components/hq';
import { PageHero } from '@/components/shell/PageHero';
import { Markdown } from '@/lib/markdown';
import type { Doc } from '@/lib/playbook';
import '@/components/board/content.css';
import './playbook.css';

const day = (iso: string | null) => (iso ? fmtDayMonth(iso) : null);

/** The playbook: what keeps working in the reels you study, rewritten by Claude from the research. */
export function Playbook({ playbook, reports, reels }: { playbook: Doc; reports: Doc[]; reels: number }) {
  const [open, setOpen] = useState<Doc | null>(null);
  return (
    <div className="cx-hq">
      <PageHero title="Playbook" subtitle="What keeps working in the reels you study, in plain words." />
      <StatCards
        items={[
          { label: 'Updated', value: day(playbook.updated), sub: playbook.text ? 'playbook.md' : undefined, empty: 'Not written yet' },
          { label: 'Reels it reads', value: reels, sub: 'Outliers with a transcript' },
          ...reports.slice(0, 2).map((r) => ({ label: r.name, value: day(r.updated), sub: r.text ? 'Open below' : undefined, empty: 'After the first scan', onClick: r.text ? () => setOpen(r) : undefined })),
        ]}
      />
      <Glass size="stage">
        <div className="cx-head">
          <div>
            <h2 className="cx-title serif">The playbook</h2>
            <p className="cx-cap">To refresh it, ask Claude: “update my playbook”. It reads the research and rewrites this page.</p>
          </div>
          <div className="cx-actions">
            {reports.map((r) => (
              <button key={r.file} type="button" className="cx-hero-link" disabled={!r.text} onClick={() => setOpen(r)}>{r.name}</button>
            ))}
          </div>
        </div>
        {playbook.text ? (
          <div className="pb-paper"><Markdown text={playbook.text} /></div>
        ) : (
          <GEmpty inline title="No playbook yet" body="Run a scan on Research, then ask Claude: “write my playbook”." />
        )}
      </Glass>
      {open && (
        <Drawer open onClose={() => setOpen(null)} title={open.name}>
          <div className="cx-wide pb-paper pb-drawer">{open.text ? <Markdown text={open.text} /> : <p>Not written yet.</p>}</div>
        </Drawer>
      )}
    </div>
  );
}
