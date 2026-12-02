import { SyncStatus } from './types';

export function classifyHttpFailure(status?: number): SyncStatus {
  if (status === 401) return 'AUTH_REQUIRED';
  if (status === 429) return 'RETRY';
  if (status && [400, 403, 404, 409, 422].includes(status)) return 'FAILED';
  return 'UNCERTAIN';
}

export function calculateNextRetry(
  attempts: number,
  now = Date.now(),
  retryAfterSeconds?: number,
  randomValue = Math.random()
) {
  const base = retryAfterSeconds ?? Math.min(300, 5 * 2 ** Math.max(0, attempts - 1));
  const jitter = base * (randomValue * 0.4 - 0.2);
  return new Date(now + Math.max(1, base + jitter) * 1000).toISOString();
}
