import type { ReactNode } from 'react';

export type PageHeroProps = {
  /** Big serif page title. */
  title: ReactNode;
  /** One plain-English line under the title. */
  subtitle?: ReactNode;
  children?: ReactNode;
  className?: string;
};

/** The centred hero every page opens with. */
export function PageHero({ title, subtitle, children, className }: PageHeroProps) {
  return (
    <section className={['hq-hero', className].filter(Boolean).join(' ')}>
      <h1 className="serif">{title}</h1>
      {subtitle != null && <p className="hq-hero-sub">{subtitle}</p>}
      {children != null && <div className="hq-hero-extra">{children}</div>}
    </section>
  );
}
