import { DEPOSIT_GL, depositRows, finalTotal } from '../deposits';
import { CostType, PricesType } from '../cost_types';

function cost(overrides: Partial<CostType>): CostType {
  return {
    id: 1,
    on_site: true,
    gl: DEPOSIT_GL,
    method: 'none',
    amount: 0,
    name: 'deposit',
    ...overrides
  };
}

function buildPrices(overrides: {
  required?: CostType[];
  optional?: CostType[];
  requiredOnSite?: CostType[];
  requiredNotOnSite?: CostType[];
  optionalOnSite?: CostType[];
  optionalNotOnSite?: CostType[];
}): PricesType {
  return {
    currency: 'EUR',
    rent_price: 0,
    discount: 0,
    discounted_price: 0,
    total_costs: {
      sub_total: 0,
      total_price: 0,
      insurances: { cancel_insurance: 0, insurance_costs: 0 },
      required_costs: {
        on_site: overrides.requiredOnSite ?? [],
        not_on_site: overrides.requiredNotOnSite ?? []
      },
      optional_costs: {
        on_site: overrides.optionalOnSite ?? [],
        not_on_site: overrides.optionalNotOnSite ?? []
      }
    },
    required_house_costs: overrides.required ?? [],
    optional_house_costs: overrides.optional ?? []
  };
}

describe('depositRows', () => {
  it('is empty without costs', () => {
    expect(depositRows(buildPrices({}))).toEqual([]);
  });

  it('skips costs that are not a deposit', () => {
    const prices = buildPrices({
      required: [cost({ id: 1, gl: '0101' })],
      requiredOnSite: [cost({ id: 1, amount: 50 })]
    });

    expect(depositRows(prices)).toEqual([]);
  });

  it('skips deposits without a price or with a zero amount', () => {
    const prices = buildPrices({
      required: [cost({ id: 1 }), cost({ id: 2 })],
      requiredOnSite: [cost({ id: 2, amount: 0 })]
    });

    expect(depositRows(prices)).toEqual([]);
  });

  it('takes the calculated amount, required before optional', () => {
    const prices = buildPrices({
      required: [cost({ id: 1, name: 'on' }), cost({ id: 2, name: 'off' })],
      optional: [
        cost({ id: 3, name: 'opt on' }),
        cost({ id: 4, name: 'opt off' })
      ],
      requiredOnSite: [cost({ id: 1, amount: 100 })],
      requiredNotOnSite: [cost({ id: 2, amount: 200 })],
      optionalOnSite: [cost({ id: 3, amount: 30 })],
      optionalNotOnSite: [cost({ id: 4, amount: 40 })]
    });

    expect(depositRows(prices)).toEqual([
      cost({ id: 1, name: 'on', amount: 100 }),
      cost({ id: 2, name: 'off', amount: 200 }),
      cost({ id: 3, name: 'opt on', amount: 30 }),
      cost({ id: 4, name: 'opt off', amount: 40 })
    ]);
  });
});

describe('finalTotal', () => {
  function withTotals(
    prices: PricesType,
    sub_total: number,
    total_price: number,
    amount_due?: number
  ): PricesType {
    return {
      ...prices,
      amount_due,
      total_costs: { ...prices.total_costs, sub_total, total_price }
    };
  }

  const withDeposit = buildPrices({
    required: [cost({ id: 1 })],
    requiredNotOnSite: [cost({ id: 1, amount: 100 })]
  });

  it('is null when it would repeat the sub total', () => {
    expect(finalTotal(withTotals(buildPrices({}), 60, 60))).toBeNull();
    expect(finalTotal(withTotals(withDeposit, 60, 10, 60))).toBeNull();
  });

  it('shows a differing total without a deposit, not labelled as deposit', () => {
    expect(finalTotal(withTotals(buildPrices({}), 120, 130))).toEqual({
      amount: 130,
      includesDeposit: false
    });
  });

  it('labels amount_due as including the deposit when there is one', () => {
    expect(finalTotal(withTotals(withDeposit, 50, 60, 160))).toEqual({
      amount: 160,
      includesDeposit: true
    });
  });

  it('does not label amount_due as including a deposit there is none of', () => {
    expect(finalTotal(withTotals(buildPrices({}), 50, 60, 70))).toEqual({
      amount: 70,
      includesDeposit: false
    });
  });

  it('does not label total_price as including the deposit on older backends', () => {
    expect(finalTotal(withTotals(withDeposit, 50, 60))).toEqual({
      amount: 60,
      includesDeposit: false
    });
  });
});
