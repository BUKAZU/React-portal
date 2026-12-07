import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ArticleCosts from '../ArticleCosts';
import type { PricesType } from '../cost_types';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('ArticleCosts', () => {
  it('lists the articles, or nothing without any', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (prices: Partial<PricesType>) =>
      act(() =>
        root.render(<ArticleCosts prices={prices as unknown as PricesType} />)
      );

    render({ currency: 'EUR' });
    expect(container.innerHTML).toBe('');
    render({
      currency: 'EUR',
      article_costs: [{ code: 'a', name: 'Boat', quantity: 2, amount: 50 }]
    });
    expect(container.textContent).toContain('2 × Boat');
    expect(container.textContent).toContain('€50.00');
  });
});
