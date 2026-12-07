import {
  addDays,
  buildWindow,
  durationOptions,
  readOrderToken,
  startOptions,
  wallClock,
  withOrderToken,
  zonedInstant
} from '../article_times';
import type { Article } from '../articles';

const article = (values: Partial<Article>) =>
  ({
    duration_step_minutes: 60,
    min_duration_minutes: null,
    max_duration_minutes: null,
    ...values
  }) as Article;

const zone = 'Europe/Amsterdam';

describe('article times', () => {
  it('converts wall-clock time in a zone, across daylight saving', () => {
    expect(zonedInstant('2026-01-10', '10:00', zone)).toBe(
      '2026-01-10T09:00:00.000Z'
    );
    expect(zonedInstant('2026-07-10', '10:00', zone)).toBe(
      '2026-07-10T08:00:00.000Z'
    );
    expect(wallClock('2026-07-09T22:00:00Z', zone)).toBe('2026-07-10 00:00');
  });

  it('builds a window of the requested length', () => {
    expect(buildWindow('2026-01-10', '10:00', 90, zone)).toEqual({
      starts_at: '2026-01-10T09:00:00.000Z',
      ends_at: '2026-01-10T10:30:00.000Z'
    });
  });

  it('lists durations from the article rules', () => {
    expect(durationOptions(article({ max_duration_minutes: 180 }))).toEqual([
      60, 120, 180
    ]);
    expect(durationOptions(article({}))).toHaveLength(8);
    expect(durationOptions(article({ min_duration_minutes: 600 }))).toEqual([
      600
    ]);
    const long = durationOptions(
      article({
        duration_step_minutes: 15,
        min_duration_minutes: 30,
        max_duration_minutes: 1440
      })
    );
    expect(long.slice(0, 3)).toEqual([30, 60, 120]);
    expect(long).toHaveLength(12);
  });

  it('lists start times that fit inside the free windows', () => {
    const windows = [
      {
        starts_at: '2026-07-10T09:00:00+02:00',
        ends_at: '2026-07-10T11:00:00+02:00'
      }
    ];
    expect(startOptions(windows, 30, 60, zone).map((s) => s.time)).toEqual([
      '09:00',
      '09:30',
      '10:00'
    ]);
    expect(startOptions(windows, 30, 180, zone)).toEqual([]);
  });

  it('keeps both instants of a repeated hour apart', () => {
    const slots = startOptions(
      [{ starts_at: '2026-10-25T00:00:00Z', ends_at: '2026-10-25T02:00:00Z' }],
      60,
      60,
      zone
    );
    expect(slots).toEqual([
      { at: '2026-10-25T00:00:00.000Z', time: '02:00' },
      { at: '2026-10-25T01:00:00.000Z', time: '02:00' }
    ]);
  });

  it('adds days across a month boundary', () => {
    expect(addDays(new Date(2026, 0, 31), 1)).toBe('2026-02-01');
  });

  it('reads, sets and removes the order token', () => {
    const url = withOrderToken('https://site.test/shop?a=1', 'abc');
    expect(url).toBe('https://site.test/shop?a=1&bu_order=abc');
    expect(readOrderToken(url)).toBe('abc');
    expect(withOrderToken(url, null)).toBe('https://site.test/shop?a=1');
    expect(readOrderToken('https://site.test/')).toBeNull();
  });
});
