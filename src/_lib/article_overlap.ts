/**
 * Framework-free rules for lines of one rental that are in use at the same
 * time: the guest's own earlier lines take units the availability and quote
 * endpoints still count as free.
 */
import type { TimeWindow } from './articles';

/** Turnaround time around a rental; absent when the API does not tell. */
export interface Buffers {
  buffer_before_minutes?: number | null;
  buffer_after_minutes?: number | null;
}

/** A line that already takes `quantity` units during its window. */
export interface BookedWindow extends TimeWindow {
  quantity: number;
}

/** Whether two windows need the same unit, the same rule as the backend's. */
export function overlaps(
  a: TimeWindow,
  b: TimeWindow,
  buffers: Buffers = {}
): boolean {
  const before = (buffers.buffer_before_minutes ?? 0) * 60_000;
  const after = (buffers.buffer_after_minutes ?? 0) * 60_000;
  return (
    Date.parse(a.starts_at) - before < Date.parse(b.ends_at) + after &&
    Date.parse(b.starts_at) - before < Date.parse(a.ends_at) + after
  );
}

/** Units that `others` take while `window` is in use. */
export function overlappingQuantity(
  window: TimeWindow,
  others: BookedWindow[],
  buffers: Buffers = {}
): number {
  return others
    .filter((other) => overlaps(window, other, buffers))
    .reduce((total, other) => total + other.quantity, 0);
}

/**
 * The quantity availability has to show as free for a line to fit next to
 * `own` units of the guest, or 0 when it cannot tell more than the quote does:
 * it answers nothing above the maximum per order, which is a per line limit.
 */
export function quantityToCheck(
  quantity: number,
  own: number,
  maxPerOrder?: number | null
): number {
  const total = quantity + own;
  return own && !(maxPerOrder && total > maxPerOrder) ? total : 0;
}

/** Whether `window` lies inside one of the free windows. */
export function isWithin(window: TimeWindow, free: TimeWindow[]): boolean {
  return free.some(
    (candidate) =>
      Date.parse(candidate.starts_at) <= Date.parse(window.starts_at) &&
      Date.parse(candidate.ends_at) >= Date.parse(window.ends_at)
  );
}
