// Waiting budget for sleeping APIs, never a retry. A timed-out mutation may
// already have committed and must not be replayed automatically.
export const API_WAIT_MS = 75000;
