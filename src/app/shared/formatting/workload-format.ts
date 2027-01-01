/** Forecast minutes can be fractional; present consistently to the nearest minute. */
export function workloadDuration(minutes: number): string {
  const value = Math.max(0, Math.round(Number.isFinite(minutes) ? minutes : 0));
  const hours = Math.floor(value / 60),
    rest = value % 60;
  return hours ? hours + 'h' + (rest ? ' ' + rest + 'm' : '') : rest + 'm';
}
export function capacityUsage(minutes: number, capacity: number): number | null {
  return capacity > 0 ? Math.round((minutes / capacity) * 100) : null;
}
