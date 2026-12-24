import {
  amountDue,
  depositRows,
  insuranceAndRequiredRows,
  onSiteCostRows,
  optionalNotOnSiteRows,
  rentRows,
  summaryPersons
} from '../cost_rows';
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

function prices(overrides: Partial<PricesType> = {}): PricesType {
  return {
    currency: 'EUR',
    rent_price: 100,
    discount: 0,
    discounted_price: 100,
    total_costs: {
      sub_total: 0,
      total_price: 60,
      insurances: { cancel_insurance: 0, insurance_costs: 0 },
      required_costs: { on_site: [], not_on_site: [] },
      optional_costs: { on_site: [], not_on_site: [] }
    },
    required_house_costs: [],
    optional_house_costs: [],
    ...overrides
  };
}

describe('summaryPersons', () => {
  it('counts babies beyond the free ones, never fewer than zero', () => {
    const house = { babies_extra: 1 };
    expect(summaryPersons({ adults: 2, children: 1, babies: 2 }, house)).toBe(
      4
    );
    expect(summaryPersons({ adults: 2, children: 1, babies: 0 }, house)).toBe(
      3
    );
  });
});

describe('rentRows', () => {
  it('shows the rent, plus the discount when there is one', () => {
    expect(rentRows(prices())).toEqual([
      { name: 'rent_price', formatName: true, amount: 100 }
    ]);
    expect(
      rentRows(prices({ discount: 10, discounted_price: 90 })).map((row) => [
        row.name,
        row.amount
      ])
    ).toEqual([
      ['rent_price', 100],
      ['discount', 10],
      ['price_after_discount', 90]
    ]);
  });
});

describe('insuranceAndRequiredRows', () => {
  it('lists priced insurances and required off-site costs', () => {
    const base = prices();
    const rows = insuranceAndRequiredRows({
      ...base,
      total_costs: {
        ...base.total_costs,
        insurances: { cancel_insurance: 0, insurance_costs: 8 },
        required_costs: {
          on_site: [],
          not_on_site: [cost({ id: 2, amount: 20 })]
        }
      },
      required_house_costs: [
        cost({ id: 1, on_site: false, method: 'none', name: 'cleaning' }),
        cost({ id: 2, on_site: false, amount: 5, name: 'tax' }),
        cost({ id: 3, on_site: false, amount: 0, name: 'skip' }),
        cost({ id: 4, on_site: false, amount: 5, name: 'uncalculated' }),
        cost({ id: 5, on_site: false, gl: '0120', name: 'deposit' }),
        cost({ id: 6, on_site: true, name: 'on site' })
      ]
    });
    expect(rows.map((row) => [row.name, row.amount, row.formatName])).toEqual([
      ['insurance_costs', 8, true],
      ['cleaning', 0, undefined],
      ['tax', 20, undefined],
      ['uncalculated', 0, undefined]
    ]);
  });

  it('copes without insurances or calculated costs', () => {
    const base = prices();
    expect(
      insuranceAndRequiredRows({
        ...base,
        total_costs: {
          ...base.total_costs,
          insurances: undefined as never,
          required_costs: { on_site: [], not_on_site: undefined as never }
        },
        required_house_costs: [cost({ on_site: false, amount: 3 })]
      })
    ).toEqual([expect.objectContaining({ amount: 0 })]);
  });

  it('keeps the method name and description of REST costs', () => {
    const rows = insuranceAndRequiredRows(
      prices({
        required_house_costs: [
          {
            ...cost({ on_site: false, method: 'none', name: 'linen' }),
            method_name: 'per stay',
            description: 'Fresh linen'
          } as CostType
        ]
      })
    );
    expect(rows[0]).toMatchObject({
      method_name: 'per stay',
      description: 'Fresh linen'
    });
  });
});

describe('optionalNotOnSiteRows', () => {
  it('lists the selected optional costs paid in advance', () => {
    const base = prices();
    const rows = optionalNotOnSiteRows({
      ...base,
      total_costs: {
        ...base.total_costs,
        optional_costs: {
          on_site: [],
          not_on_site: [
            cost({ id: 11, amount: 15, nr_of_items: 1 }),
            cost({ id: 12, amount: 7, nr_of_items: 2 }),
            cost({ id: 13, amount: 0, nr_of_items: 0 })
          ]
        }
      },
      optional_house_costs: [
        cost({ id: 10, on_site: false, method: 'none', amount: 5 }),
        cost({ id: 11, on_site: false, method: 'on_site', amount: 3 }),
        cost({ id: 12, on_site: false, amount: 2 }),
        cost({ id: 13, on_site: false, method: 'on_site', amount: 1 }),
        cost({ id: 14, on_site: false, amount: 2 }),
        cost({ id: 15, on_site: false, gl: '0120', method: 'none' })
      ]
    });
    expect(rows.map((row) => [row.amount, row.forceMethod])).toEqual([
      [5, undefined],
      [3, true],
      [7, undefined]
    ]);
  });

  it('copes without calculated costs', () => {
    const base = prices();
    expect(
      optionalNotOnSiteRows({
        ...base,
        total_costs: {
          ...base.total_costs,
          optional_costs: { on_site: [], not_on_site: undefined as never }
        },
        optional_house_costs: [
          cost({ on_site: false, method: 'on_site' }),
          cost({ on_site: false })
        ]
      })
    ).toEqual([]);
  });
});

describe('onSiteCostRows', () => {
  it('turns required and selected optional on-site costs into rows', () => {
    const base = prices();
    const rows = onSiteCostRows({
      ...base,
      total_costs: {
        ...base.total_costs,
        required_costs: {
          on_site: [cost({ id: 2, amount: 9 })],
          not_on_site: []
        },
        optional_costs: {
          on_site: [cost({ id: 3, nr_of_items: 1 })],
          not_on_site: []
        }
      },
      required_house_costs: [cost({ id: 2, amount: 3, name: 'tax' })],
      optional_house_costs: [
        cost({ id: 3, method: 'on_site', amount: 4, name: 'bike' })
      ]
    });
    expect(rows).toEqual([
      expect.objectContaining({ name: 'tax', amount: 9 }),
      expect.objectContaining({ name: 'bike', amount: 4, forceMethod: true })
    ]);
  });
});

describe('depositRows', () => {
  it('only lists deposits (gl 0120) with a positive amount', () => {
    const base = prices();
    const rows = depositRows({
      ...base,
      total_costs: {
        ...base.total_costs,
        required_costs: {
          on_site: [cost({ id: 1, amount: 5 }), cost({ id: 3, amount: 0 })],
          not_on_site: [cost({ id: 4, amount: 6 })]
        },
        optional_costs: {
          on_site: [cost({ id: 2, amount: 7 })],
          not_on_site: [cost({ id: 5, amount: 8 })]
        }
      },
      required_house_costs: [
        cost({ id: 1, gl: '0120', name: 'deposit_on' }),
        cost({ id: 3, gl: '0120', name: 'deposit_zero' }),
        cost({ id: 4, gl: '0100', name: 'not a deposit' })
      ],
      optional_house_costs: [
        cost({ id: 2, gl: '0120', name: 'optional_deposit' }),
        cost({ id: 6, gl: '0120', name: 'not calculated' })
      ]
    });
    expect(rows.map((row) => [row.name, row.amount])).toEqual([
      ['deposit_on', 5],
      ['optional_deposit', 7]
    ]);
  });
});

describe('amountDue', () => {
  it('prefers amount_due over the total price', () => {
    expect(amountDue(prices({ amount_due: 160 }))).toBe(160);
    expect(amountDue(prices())).toBe(60);
  });
});
