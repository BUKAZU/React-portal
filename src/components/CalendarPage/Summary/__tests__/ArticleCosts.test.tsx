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

  it('shows the basis of whole-stay articles instead of their times', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const stayLine = {
      quantity: 2,
      starts_at: '2026-07-10T15:00:00Z',
      ends_at: '2026-07-17T10:00:00Z'
    };
    const render = (nights?: number, unitPrice?: number) =>
      act(() =>
        root.render(
          <ArticleCosts
            prices={
              {
                currency: 'EUR',
                nights,
                article_costs: [
                  {
                    ...stayLine,
                    code: 'linen',
                    name: 'Linen',
                    unit_price: unitPrice,
                    amount: 140
                  },
                  { ...stayLine, code: 'cot', name: 'Cot', amount: 30 }
                ]
              } as unknown as PricesType
            }
            articles={[
              article({
                code: 'linen',
                booked_per_stay: true,
                stay_price_basis: 'per_night'
              }),
              article({
                code: 'cot',
                booked_per_stay: true,
                stay_price_basis: 'per_stay'
              })
            ]}
          />
        )
      );

    render(7, 70);
    let [linen, cot] = Array.from(container.querySelectorAll('small'));
    expect(linen.textContent).toBe('7 nights × €10.00');
    expect(cot.textContent).toBe('For your whole stay');
    expect(container.textContent).toContain('€140.00');

    // Without the nights from the API it cannot split the amount.
    render(undefined, 70);
    [linen] = Array.from(container.querySelectorAll('small'));
    expect(linen.textContent).toBe('For your whole stay');
  });
});
