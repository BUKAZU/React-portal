import { sumAmounts, toOrderLines, type CartLine } from '../article_cart';

const line = { code: 'a', quantity: 2, amount: 10 } as CartLine;

describe('article cart', () => {
  it('sums and maps lines', () => {
    const timed = {
      ...line,
      window: { starts_at: 's', ends_at: 'e' }
    };
    expect(sumAmounts([line, timed])).toBe(20);
    expect(toOrderLines([line, timed])).toEqual([
      { code: 'a', quantity: 2 },
      { code: 'a', quantity: 2, starts_at: 's', ends_at: 'e' }
    ]);
  });
});
