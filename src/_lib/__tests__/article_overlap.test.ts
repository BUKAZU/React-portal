import {
  isWithin,
  overlappingQuantity,
  overlaps,
  quantityToCheck
} from '../article_overlap';

const window = (from: string, to: string) => ({
  starts_at: `2026-07-10T${from}:00Z`,
  ends_at: `2026-07-10T${to}:00Z`
});

describe('overlaps', () => {
  const morning = window('09:00', '11:00');

  it('counts shared time, not windows that only touch', () => {
    expect(overlaps(morning, window('10:00', '12:00'))).toBe(true);
    expect(overlaps(morning, window('11:00', '12:00'))).toBe(false);
    expect(overlaps(window('11:00', '12:00'), morning)).toBe(false);
  });

  it('keeps the buffers free between rentals', () => {
    const buffers = { buffer_before_minutes: 15, buffer_after_minutes: 15 };
    expect(overlaps(morning, window('11:15', '12:00'), buffers)).toBe(true);
    expect(overlaps(window('11:15', '12:00'), morning, buffers)).toBe(true);
    expect(overlaps(morning, window('11:30', '12:00'), buffers)).toBe(false);
    expect(
      overlaps(morning, window('11:00', '12:00'), {
        buffer_before_minutes: null
      })
    ).toBe(false);
  });
});

describe('overlappingQuantity', () => {
  it('adds up the quantities of the overlapping lines', () => {
    const others = [
      { ...window('09:00', '10:00'), quantity: 2 },
      { ...window('10:00', '11:00'), quantity: 1 },
      { ...window('14:00', '15:00'), quantity: 4 }
    ];
    expect(overlappingQuantity(window('09:30', '10:30'), others)).toBe(3);
    expect(overlappingQuantity(window('12:00', '13:00'), others)).toBe(0);
  });
});

describe('quantityToCheck', () => {
  it('asks for the combined quantity only when availability can answer', () => {
    expect(quantityToCheck(1, 0, 2)).toBe(0);
    expect(quantityToCheck(1, 1, 2)).toBe(2);
    expect(quantityToCheck(2, 1, 2)).toBe(0);
    expect(quantityToCheck(2, 1, null)).toBe(3);
  });
});

describe('isWithin', () => {
  it('needs one free window around the whole time', () => {
    const free = [window('09:00', '11:00'), window('11:00', '13:00')];
    expect(isWithin(window('09:00', '11:00'), free)).toBe(true);
    expect(isWithin(window('10:00', '12:00'), free)).toBe(false);
  });
});
