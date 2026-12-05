/** The top bar's pills, left to right. Add a page: make app/<name>/page.tsx, then add it here. */
export type Pill = { href: string; label: string };

export const PILLS: Pill[] = [
  { href: '/pipeline', label: 'Board' },
  { href: '/research', label: 'Research' },
  { href: '/creators', label: 'Creators' },
  { href: '/playbook', label: 'Playbook' },
];

/** Connections: the small link at the right of the top bar. */
export const SETTINGS_HREF = '/connections';

/** True when `pathname` is `href` or one of its sub-routes. */
export function routeMatches(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
