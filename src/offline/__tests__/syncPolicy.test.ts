import { calculateNextRetry, classifyHttpFailure } from '../syncPolicy';

describe('syncPolicy', () => {
  it.each([
    [401, 'AUTH_REQUIRED'],
    [429, 'RETRY'],
    [400, 'FAILED'],
    [403, 'FAILED'],
    [422, 'FAILED'],
    [500, 'UNCERTAIN'],
    [undefined, 'UNCERTAIN'],
  ])('classifica HTTP %s como %s', (status, expected) => {
    expect(classifyHttpFailure(status)).toBe(expected);
  });

  it('aplica backoff exponencial e limita a base em 300 segundos', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    expect(calculateNextRetry(1, now, undefined, 0.5)).toBe('2026-01-01T00:00:05.000Z');
    expect(calculateNextRetry(2, now, undefined, 0.5)).toBe('2026-01-01T00:00:10.000Z');
    expect(calculateNextRetry(20, now, undefined, 0.5)).toBe('2026-01-01T00:05:00.000Z');
  });

  it('respeita Retry-After', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    expect(calculateNextRetry(1, now, 60, 0.5)).toBe('2026-01-01T00:01:00.000Z');
  });
});
