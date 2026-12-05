import type { ReactNode } from 'react';
import { GlassLabel } from './Glass';

export type StatTone = 'up' | 'down' | 'warn' | 'neutral';
export type StatItem = {
  label: ReactNode;
  /** The big number. null = no data: the card says so plainly instead of showing a made-up figure. */
  value: ReactNode | null;
  /** One line under the number, e.g. "+12% on last week". */
  sub?: ReactNode;
  /** Colours the sub-line: up = green, down = red, warn = amber. */
  tone?: StatTone;
  /** What to say when value is null. Default "No data yet". */
  empty?: string;
  onClick?: () => void;
};

/** A row of 3 to 4 stat cards: label, big serif number, a toned sub-line. Fits 4 / 2 / 1 columns. */
export function StatCards({ items, className }: { items: StatItem[]; className?: string }) {
  return (
    <section className={['hq-stats', className].filter(Boolean).join(' ')} data-count={items.length}>
      {items.map((s, i) => {
        const Tag = s.onClick ? 'button' : 'div';
        return (
          <Tag key={i} type={s.onClick ? 'button' : undefined} onClick={s.onClick} className="hq-glass hq-stat">
            <GlassLabel>{s.label}</GlassLabel>
            {s.value == null ? (
              <div className="hq-stat-empty">{s.empty ?? 'No data yet'}</div>
            ) : (
              <>
                <div className="hq-stat-v serif">{s.value}</div>
                {s.sub != null && (
                  <div className="hq-stat-s" data-tone={s.tone ?? 'neutral'}>
                    {s.tone === 'up' ? '↑ ' : s.tone === 'down' ? '↓ ' : ''}
                    {s.sub}
                  </div>
                )}
              </>
            )}
          </Tag>
        );
      })}
    </section>
  );
}
