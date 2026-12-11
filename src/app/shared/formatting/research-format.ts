/** Calendar dates are already in the workspace timezone: format without shifting them. */
export function researchDate(value: string, weekday = false): string {
  const date = new Date(value + 'T12:00:00Z');
  if (!Number.isFinite(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
    ...(weekday ? { weekday: 'long' as const } : {}),
  }).format(date);
}
export function researchTimestamp(value: string, timezone: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Time unavailable';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
export function researchNumber(value: number, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits }).format(value);
}
/** Display only: callers supply authoritative measured or effective seconds. */
export function researchDuration(seconds: number, includeSeconds = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Duration unavailable';
  const total = Math.floor(seconds),
    hours = Math.floor(total / 3600),
    minutes = Math.floor((total % 3600) / 60);
  return [
    hours ? hours + 'h' : '',
    hours || minutes || !includeSeconds ? minutes + 'm' : '',
    includeSeconds && (total % 60 || !total) ? (total % 60) + 's' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
