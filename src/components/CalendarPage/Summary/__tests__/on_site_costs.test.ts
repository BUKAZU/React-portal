import {
  onSiteRows,
  optionalOnSiteRows,
  requiredOnSiteRows
} from '../on_site_costs';
import { CostType, PricesType } from '../cost_types';

function cost(overrides: Partial<CostType>): CostType {
  return {
    id: 1,
    on_site: true,
    gl: '0100',
    method: 'per_unit',
    amount: 0,
    name: 'cost',
    ...overrides
  };
}

function buildPrices(overrides: {
  required?: CostType[];
  optional?: CostType[];
  requiredTotals?: CostType[];
  optionalTotals?: CostType[];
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
        on_site: overrides.requiredTotals ?? [],
        not_on_site: []
      },
      optional_costs: {
        on_site: overrides.optionalTotals as CostType[],
        not_on_site: []
      }
    },
    required_house_costs: overrides.required ?? [],
    optional_house_costs: overrides.optional ?? []
  };
}

describe('requiredOnSiteRows', () => {
  it('skips costs not paid on site and the deposit', () => {
    const prices = buildPrices({
      required: [cost({ id: 1, on_site: false }), cost({ id: 2, gl: '0120' })]
    });

    expect(requiredOnSiteRows(prices)).toEqual([]);
  });

  it('keeps method none as is and takes the calculated amount otherwise', () => {
    const none = cost({ id: 1, method: 'none', amount: 4 });
    const prices = buildPrices({
      required: [none, cost({ id: 2 }), cost({ id: 3, amount: 6 })],
      requiredTotals: [cost({ id: 2, amount: 9 })]
    });

    expect(requiredOnSiteRows(prices)).toEqual([
      none,
      cost({ id: 2, amount: 9 }),
      cost({ id: 3, amount: 0 })
    ]);
  });
});

describe('optionalOnSiteRows', () => {
  it('skips costs not paid on site and the deposit', () => {
    const prices = buildPrices({
      optional: [cost({ id: 1, on_site: false }), cost({ id: 2, gl: '0120' })],
      optionalTotals: [cost({ id: 1, amount: 5 }), cost({ id: 2, amount: 5 })]
    });

    expect(optionalOnSiteRows(prices)).toEqual([]);
  });

  it('always shows method none', () => {
    const none = cost({ id: 1, method: 'none', amount: 5 });
    const prices = buildPrices({ optional: [none], optionalTotals: [] });

    expect(optionalOnSiteRows(prices)).toEqual([none]);
  });

  it('shows method on_site only when items were selected', () => {
    const prices = buildPrices({
      optional: [
        cost({ id: 1, method: 'on_site', amount: 3 }),
        cost({ id: 2, method: 'on_site' }),
        cost({ id: 3, method: 'on_site' })
      ],
      optionalTotals: [
        cost({ id: 1, nr_of_items: 2 }),
        cost({ id: 2, nr_of_items: 0 })
      ]
    });

    expect(optionalOnSiteRows(prices)).toEqual([
      { ...cost({ id: 1, method: 'on_site', amount: 3 }), forceMethod: true }
    ]);
  });

  it('shows other methods only with a positive calculated amount', () => {
    const prices = buildPrices({
      optional: [cost({ id: 1 }), cost({ id: 2 }), cost({ id: 3 })],
      optionalTotals: [cost({ id: 1, amount: 7 }), cost({ id: 2, amount: 0 })]
    });

    expect(optionalOnSiteRows(prices)).toEqual([cost({ id: 1, amount: 7 })]);
  });

  it('copes with a missing optional on_site total', () => {
    const prices = buildPrices({
      optional: [cost({ id: 1 }), cost({ id: 2, method: 'on_site' })]
    });

    expect(optionalOnSiteRows(prices)).toEqual([]);
  });
});

describe('onSiteRows', () => {
  it('is empty when there are only off-site costs (issue #602)', () => {
    const prices = buildPrices({
      required: [
        cost({ id: 1, on_site: false, name: 'tourist tax' }),
        cost({ id: 2, on_site: false, method: 'none', name: 'cleaning' })
      ],
      optionalTotals: []
    });

    expect(onSiteRows(prices)).toEqual([]);
  });

  it('lists required rows before selected optional rows', () => {
    const prices = buildPrices({
      required: [cost({ id: 1, method: 'none' })],
      optional: [cost({ id: 2 })],
      optionalTotals: [cost({ id: 2, amount: 4 })]
    });

    expect(onSiteRows(prices).map((row) => row.id)).toEqual([1, 2]);
  });
});
