/** "just now", "5 minutes ago", "yesterday"...; "" when it is not known (src/chrome/frames/profiles.tsx `timeAgo`). */
export function timeAgo(ms: number, now = Date.now()): string {
  if (!(ms > 0)) return '';
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const d = Math.max(0, now - ms);
  const n = (v: number, unit: string): string => `${Math.floor(v)} ${unit}${Math.floor(v) === 1 ? '' : 's'} ago`;
  if (d < MIN) return 'just now';
  if (d < HOUR) return n(d / MIN, 'minute');
  if (d < DAY) return n(d / HOUR, 'hour');
  if (d < 2 * DAY) return 'yesterday';
  if (d < 14 * DAY) return n(d / DAY, 'day');
  if (d < 60 * DAY) return n(d / (7 * DAY), 'week');
  if (d < 365 * DAY) return n(d / (30 * DAY), 'month');
  return n(d / (365 * DAY), 'year');
}
