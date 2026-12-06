export interface AccountSession {
  id: string;
  current: boolean;
  createdAt: string;
  lastActivityAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
}
export function orderedSessions(sessions: readonly AccountSession[]) {
  return [...sessions].sort(
    (a, b) =>
      Number(b.current) - Number(a.current) ||
      Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt) ||
      a.id.localeCompare(b.id),
  );
}
