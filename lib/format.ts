/** Numbers and dates as text. Safe in the browser. */

/** 0, 999, 1.2k, 12k, 1.4M */
export function fmtCount(n: number): string {
  const a = Math.abs(n);
  const strip = (s: string) => s.replace(/\.0$/, '');
  let out: string;
  if (a >= 1e6) out = `${strip((a / 1e6).toFixed(a >= 1e7 ? 0 : 1))}M`;
  else if (a >= 1e3) out = `${strip((a / 1e3).toFixed(a >= 1e4 ? 0 : 1))}k`;
  else out = String(Math.round(a));
  return n < 0 ? `−${out}` : out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 21 Sep, in this computer's time zone. Built by hand so the server and the browser print the same text. */
export function fmtDayMonth(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
