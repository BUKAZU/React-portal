/** Framework-free time and URL rules for ordering articles. */
import type { Article, TimeWindow } from './articles';

const MINUTE = 60_000;
const MAX_DURATION_CHOICES = 12;
/** Longest duration offered when the article sets no maximum. */
const DEFAULT_MAX_MINUTES = 8 * 60;
export const ORDER_PARAM = 'bu_order';

const pad = (value: number): string => String(value).padStart(2, '0');

/** `yyyy-MM-dd HH:mm` as a clock in `timeZone` shows it at `instant`. */
export function wallClock(instant: number | string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).formatToParts(new Date(instant));
  const get = (type: string): string =>
    parts.find((part) => part.type === type)!.value;
  // Some engines write midnight as hour 24 when hour12 is false.
  const hour = pad(Number(get('hour')) % 24);
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}`;
}

/** Offset of `timeZone` from UTC at `instant`, in minutes. */
function zoneOffset(instant: number, timeZone: string): number {
  const wall = Date.parse(`${wallClock(instant, timeZone).replace(' ', 'T')}Z`);
  return Math.round((wall - instant) / MINUTE);
}

/** The instant a wall-clock time in the article's zone refers to, as ISO 8601. */
export function zonedInstant(
  date: string,
  time: string,
  timeZone: string
): string {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const guess = wall - zoneOffset(wall, timeZone) * MINUTE;
  return new Date(wall - zoneOffset(guess, timeZone) * MINUTE).toISOString();
}

export function buildWindow(
  date: string,
  time: string,
  minutes: number,
  timeZone: string
): TimeWindow {
  const starts_at = zonedInstant(date, time, timeZone);
  return {
    starts_at,
    ends_at: new Date(Date.parse(starts_at) + minutes * MINUTE).toISOString()
  };
}

/** The durations (minutes) a guest can choose; long ranges keep whole hours only. */
export function durationOptions(article: Article): number[] {
  const step = article.duration_step_minutes;
  const min = article.min_duration_minutes || step;
  const max =
    article.max_duration_minutes || Math.max(min, DEFAULT_MAX_MINUTES);
  const all: number[] = [];
  for (let minutes = min; minutes <= max; minutes += step) all.push(minutes);

  if (all.length <= MAX_DURATION_CHOICES) return all;
  return all
    .filter((minutes) => minutes === min || minutes % 60 === 0)
    .slice(0, MAX_DURATION_CHOICES);
}

export interface Slot {
  /** The instant, ISO 8601. */
  at: string;
  /** Article-local `HH:mm`; repeats when the clocks go back. */
  time: string;
}

/**
 * Start times that leave room for `minutes` inside one
 * of the free windows.
 */
export function startOptions(
  windows: TimeWindow[],
  stepMinutes: number,
  minutes: number,
  timeZone: string
): Slot[] {
  const result: Slot[] = [];
  windows.forEach((window) => {
    const last = Date.parse(window.ends_at) - minutes * MINUTE;
    for (
      let at = Date.parse(window.starts_at);
      at <= last;
      at += stepMinutes * MINUTE
    ) {
      result.push({
        at: new Date(at).toISOString(),
        time: wallClock(at, timeZone).slice(11)
      });
    }
  });
  return result;
}

/** `yyyy-MM-dd` of the day `days` after `from`, in local time. */
export function addDays(from: Date, days: number): string {
  const date = new Date(
    from.getFullYear(),
    from.getMonth(),
    from.getDate() + days
  );
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function readOrderToken(href: string): string | null {
  return new URL(href).searchParams.get(ORDER_PARAM);
}

/** The current page URL with the order token set, or removed when null. */
export function withOrderToken(href: string, token: string | null): string {
  const url = new URL(href);
  if (token) {
    url.searchParams.set(ORDER_PARAM, token);
  } else {
    url.searchParams.delete(ORDER_PARAM);
  }
  return url.toString();
}
