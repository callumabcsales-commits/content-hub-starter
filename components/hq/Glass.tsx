import type { ElementType, HTMLAttributes, ReactNode } from 'react';

export type GlassProps = HTMLAttributes<HTMLElement> & {
  /** 'card' = 24px radius (default), 'stage' = 28px for big hero panels. */
  size?: 'card' | 'stage';
  /** Inner padding in px; 0 for edge-to-edge content. Default 20. */
  pad?: 0 | 16 | 20 | 24;
  as?: ElementType;
  children?: ReactNode;
};

/** One panel of dark glass: rgba(12,16,20,.48), 16% white edge, blur(24px) saturate(1.3). */
export function Glass({ size = 'card', pad = 20, as: Tag = 'div', className, children, ...rest }: GlassProps) {
  return (
    <Tag {...rest} className={['hq-glass', size === 'stage' ? 'hq-glass-stage' : '', className].filter(Boolean).join(' ')} style={{ padding: pad, ...rest.style }}>
      {children}
    </Tag>
  );
}

/** The small uppercase label (11px, .14em, faint). */
export function GlassLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={['hq-label', className].filter(Boolean).join(' ')}>{children}</div>;
}
