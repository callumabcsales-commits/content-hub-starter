'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PILLS, SETTINGS_HREF, routeMatches } from './nav';
import { SceneSwitch } from './Backdrop';

/** Three columns so nothing overlaps: name | centred pill nav | Connections link + backdrop switch. */
export function TopBar({ name }: { name: string }) {
  const pathname = usePathname() ?? '/';
  const onSettings = routeMatches(pathname, SETTINGS_HREF);
  return (
    <header className="hq-top">
      <Link href="/" className="hq-logo">
        {name}
      </Link>
      <nav aria-label="Main" className="hq-nav">
        {PILLS.map((p) => {
          const on = routeMatches(pathname, p.href);
          return (
            <Link key={p.href} href={p.href} aria-current={on ? 'page' : undefined} className={on ? 'on' : undefined}>
              {p.label}
            </Link>
          );
        })}
      </nav>
      <div className="hq-top-right">
        <Link href={SETTINGS_HREF} className={`hq-settings${onSettings ? ' on' : ''}`} aria-current={onSettings ? 'page' : undefined}>
          Connections
        </Link>
        <SceneSwitch />
      </div>
    </header>
  );
}
