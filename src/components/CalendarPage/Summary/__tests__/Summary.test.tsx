import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import Summary from '..';
import { AppContext } from '../../../AppContext';
import { CurrencyContext } from '../../../CurrencyContext';
import type { HouseType } from '../../../../types';
import type { FormState } from '../../formParts/formState';
import type { PossibleValues } from '../../formParts/form_types';
import type { PricesType } from '../cost_types';

const mockCreateStayCard = jest.fn();
const mockMountCostSummary = jest.fn();
const mockUnmountCosts = jest.fn();

jest.mock('../summaryView', () => ({
  createStayCard: (...args: unknown[]) => mockCreateStayCard(...args),
  mountCostSummary: (...args: unknown[]) => mockMountCostSummary(...args)
}));
jest.mock('../../formParts/BookingOrOption', () => () => (
  <div data-testid="booking-or-option" />
));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const house = {
  babies_extra: 1,
  articles: [{ code: 'boat' }]
} as unknown as HouseType;

const values = {
  arrivalDate: { date: '2025-06-01' },
  departureDate: { date: '2025-06-08' },
  costs: { 3: '1' },
  adults: 2,
  children: 1,
  babies: 2,
  discount: 10,
  discount_code: 'CODE10',
  cancel_insurance: '1'
} as unknown as PossibleValues;

const formWith = (changes: Partial<PossibleValues> = {}): FormState => ({
  values: { ...values, ...changes },
  errors: {},
  touched: {},
  setFieldValue: () => undefined
});
const form = formWith();

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  jest.clearAllMocks();
  mockCreateStayCard.mockImplementation(
    (_house: unknown, _values: unknown, onChangeDates?: () => void) => {
      const card = document.createElement('button');
      card.className = 'stay-card';
      if (onChangeDates) card.addEventListener('click', onChangeDates);
      return card;
    }
  );
  mockMountCostSummary.mockImplementation((node: HTMLElement) => {
    node.textContent = 'costs';
    return mockUnmountCosts;
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(
  props: Partial<React.ComponentProps<typeof Summary>> = {},
  locale: 'en' | 'nl' = 'en'
) {
  act(() => {
    root.render(
      <AppContext.Provider
        value={{
          portalCode: 'portal',
          objectCode: 'object',
          locale,
          apiUrl: 'https://api.bukazu.com/graphql'
        }}
      >
        <CurrencyContext.Provider
          value={{
            currency: 'USD',
            setCurrency: () => undefined,
            allowed: ['EUR', 'USD'],
            multiCurrency: true
          }}
        >
          <Summary house={house} form={form} {...props} />
        </CurrencyContext.Provider>
      </AppContext.Provider>
    );
  });
}

function reportPrices(prices: PricesType | null): void {
  const options = mockMountCostSummary.mock.calls.at(-1)?.[2] as {
    onPrices: (prices: PricesType | null) => void;
  };
  act(() => options.onPrices(prices));
}

describe('Summary', () => {
  it('stacks the stay card, booking/option and the costs', () => {
    const onChangeDates = jest.fn();
    render({ onChangeDates });

    const summary = container.querySelector('.bu-summary') as HTMLElement;
    const [stay, option, costs] = Array.from(summary.children) as HTMLElement[];
    expect(stay.style.display).toBe('contents');
    expect(stay.querySelector('.stay-card')).not.toBeNull();
    expect(option.getAttribute('data-testid')).toBe('booking-or-option');
    expect(costs.style.display).toBe('contents');
    expect(costs.textContent).toBe('costs');

    expect(mockCreateStayCard).toHaveBeenCalledWith(
      house,
      values,
      onChangeDates
    );
    act(() => (stay.firstElementChild as HTMLElement).click());
    expect(onChangeDates).toHaveBeenCalledTimes(1);
  });

  it('requests the price for the stay and the house articles', () => {
    const articles = [{ code: 'boat', quantity: 1 }] as never;
    render({ articles });

    expect(mockMountCostSummary).toHaveBeenCalledTimes(1);
    expect(mockMountCostSummary).toHaveBeenCalledWith(
      expect.any(HTMLDivElement),
      {
        apiUrl: 'https://api.bukazu.com/graphql',
        locale: 'en',
        portalCode: 'portal',
        objectCode: 'object',
        startsAt: '2025-06-01',
        endsAt: '2025-06-08',
        persons: 4,
        currency: 'USD',
        costs: values.costs,
        discount: 10,
        discountCode: 'CODE10',
        cancelInsurance: 1,
        articles
      },
      {
        articles: house.articles,
        onPrices: expect.any(Function),
        onRefused: expect.any(Function)
      }
    );
  });

  it('reports prices to the latest callback without refetching', () => {
    const first = jest.fn();
    const second = jest.fn();
    render({ onPrices: first });
    render({ onPrices: second });

    expect(mockMountCostSummary).toHaveBeenCalledTimes(1);
    const prices = { currency: 'EUR' } as PricesType;
    reportPrices(prices);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(prices);
  });

  it('reports refused lines to the latest callback', () => {
    const first = jest.fn();
    const second = jest.fn();
    render({ onRefused: first });
    render({ onRefused: second });

    const { onRefused } = mockMountCostSummary.mock.calls[0][2] as {
      onRefused: (lines: unknown[]) => void;
    };
    onRefused([{ code: 'boat' }]);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith([{ code: 'boat' }]);
  });

  it('works without an onPrices callback', () => {
    render();
    expect(() => reportPrices(null)).not.toThrow();
  });

  it('redraws the stay card and refetches when the locale changes', () => {
    render();
    render({}, 'nl');
    expect(mockCreateStayCard).toHaveBeenCalledTimes(2);
    expect(mockMountCostSummary).toHaveBeenCalledTimes(2);
    expect(mockMountCostSummary.mock.calls[1][1]).toMatchObject({
      locale: 'nl'
    });
  });

  it('refetches with the new house articles', () => {
    render();
    const articles = [{ code: 'canoe' }] as unknown as HouseType['articles'];
    render({ house: { ...house, articles } });
    expect(mockMountCostSummary).toHaveBeenCalledTimes(2);
    expect(mockMountCostSummary.mock.calls[1][2]).toMatchObject({ articles });
  });

  it('does not refetch for a new house with the same articles', () => {
    render();
    render({ house: { ...house } });
    expect(mockMountCostSummary).toHaveBeenCalledTimes(1);
    expect(mockCreateStayCard).toHaveBeenCalledTimes(2);
  });

  it('refetches when the request changes and cleans up on unmount', () => {
    render();
    render({ form: formWith({ discount: 20 }) });

    expect(mockUnmountCosts).toHaveBeenCalledTimes(1);
    expect(mockMountCostSummary).toHaveBeenCalledTimes(2);
    expect(mockMountCostSummary.mock.calls[1][1]).toMatchObject({
      discount: 20
    });
    // The new values object also redraws the stay card.
    expect(mockCreateStayCard).toHaveBeenCalledTimes(2);

    act(() => root.unmount());
    expect(mockUnmountCosts).toHaveBeenCalledTimes(2);
    act(() => {
      root = createRoot(container);
    });
  });
});
