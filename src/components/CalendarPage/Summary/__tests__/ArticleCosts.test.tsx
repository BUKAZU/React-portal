import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ArticleCosts from '../ArticleCosts';
import type { PricesType } from '../cost_types';
import { article } from '../../../../__mocks__/articleFixtures';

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
    expect(container.querySelector('small')).toBeNull();

    const timed = {
      code: 'a',
      name: 'Boat',
      quantity: 1,
      amount: 25,
      starts_at: '2026-07-10T09:00:00Z',
      ends_at: '2026-07-10T11:00:00Z'
    };
    act(() =>
      root.render(
        <ArticleCosts
          prices={
            {
              currency: 'EUR',
              article_costs: [
                timed,
                { ...timed, code: 'b', ends_at: '2026-07-11T09:00:00Z' }
              ]
            } as unknown as PricesType
          }
          articles={[article({ code: 'a', time_zone: 'Europe/Amsterdam' })]}
        />
      )
    );
    const [first, second] = Array.from(container.querySelectorAll('small'));
    expect(first.textContent).toContain('11:00 – 13:00 · 2 h');
    expect(second.textContent).toMatch(/09:00 – .*11 Jul, 09:00/);
  });
});
