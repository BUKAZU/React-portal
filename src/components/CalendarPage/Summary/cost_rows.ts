import type { HouseType } from '../../../types';
import type { PossibleValues } from '../formParts/form_types';
import { CostType, PricesType } from './cost_types';
import { DEPOSIT_GL, onSiteRows, type OnSiteRow } from './on_site_costs';

/**
 * One line of a cost section. House costs from the REST price endpoint also
 * carry `method_name` and `description`, which the line shows when present.
 */
export type CostRowData = {
  name: string;
  amount: number;
  /** Translate `name` instead of showing it as is. */
  formatName?: boolean;
  method_name?: string;
  /** Show the method name after the amount, not only in place of it. */
  forceMethod?: boolean;
  description?: string;
};

function costRow(
  cost: CostType | OnSiteRow,
  amount = cost.amount
): CostRowData {
  const extra = cost as CostType & {
    method_name?: string;
    description?: string;
    forceMethod?: boolean;
  };
  return {
    name: cost.name,
    amount,
    method_name: extra.method_name,
    forceMethod: extra.forceMethod,
    description: extra.description
  };
}

function isNotOnSite(cost: CostType): boolean {
  return !cost.on_site && cost.gl !== DEPOSIT_GL;
}

/** Guests that count towards the price: babies beyond the free ones count. */
export function summaryPersons(
  values: Pick<PossibleValues, 'adults' | 'children' | 'babies'>,
  house: Pick<HouseType, 'babies_extra'>
): number {
  const babies = Math.max(
    0,
    Number(values.babies) - Number(house.babies_extra)
  );
  return Number(values.children) + Number(values.adults) + babies;
}

/** The rent, and the discount with the discounted rent when there is one. */
export function rentRows(prices: PricesType): CostRowData[] {
  const rows: CostRowData[] = [
    { name: 'rent_price', formatName: true, amount: prices.rent_price }
  ];
  if (prices.discount > 0) {
    rows.push(
      { name: 'discount', formatName: true, amount: prices.discount },
      {
        name: 'price_after_discount',
        formatName: true,
        amount: prices.discounted_price
      }
    );
  }
  return rows;
}

/** Insurances with a price, then the required costs paid in advance. */
export function insuranceAndRequiredRows(prices: PricesType): CostRowData[] {
  const { insurances, required_costs } = prices.total_costs;
  const rows: CostRowData[] = Object.entries(insurances ?? {})
    .filter(([, amount]) => amount > 0)
    .map(([name, amount]) => ({ name, formatName: true, amount }));

  prices.required_house_costs.filter(isNotOnSite).forEach((cost) => {
    if (cost.method === 'none') {
      rows.push(costRow(cost));
    } else if (cost.amount !== 0) {
      const amount =
        required_costs.not_on_site?.find((x) => x.id == cost.id)?.amount ?? 0;
      rows.push(costRow(cost, amount));
    }
  });
  return rows;
}

/** Optional costs paid in advance that the guest selected. */
export function optionalNotOnSiteRows(prices: PricesType): CostRowData[] {
  const { not_on_site } = prices.total_costs.optional_costs;
  const rows: CostRowData[] = [];
  prices.optional_house_costs.filter(isNotOnSite).forEach((cost) => {
    const selected = not_on_site?.find((x) => x.id == cost.id);
    if (cost.method === 'none') {
      rows.push(costRow(cost));
    } else if (cost.method === 'on_site') {
      if ((selected?.nr_of_items ?? 0) > 0) {
        rows.push({ ...costRow(cost), forceMethod: true });
      }
    } else {
      const amount = selected?.amount ?? 0;
      if (amount > 0) rows.push(costRow(cost, amount));
    }
  });
  return rows;
}

/** Every row of the on-site section, as cost rows. */
export function onSiteCostRows(prices: PricesType): CostRowData[] {
  return onSiteRows(prices).map((cost) => costRow(cost));
}

/** Deposits with a calculated amount, shown between the two totals. */
export function depositRows(prices: PricesType): CostRowData[] {
  const { required_costs, optional_costs } = prices.total_costs;
  const pairs: [CostType[], CostType[]][] = [
    [prices.required_house_costs, required_costs.on_site],
    [prices.required_house_costs, required_costs.not_on_site],
    [prices.optional_house_costs, optional_costs.on_site],
    [prices.optional_house_costs, optional_costs.not_on_site]
  ];
  const rows: CostRowData[] = [];
  pairs.forEach(([costs, calculated]) => {
    costs.forEach((cost) => {
      const price = calculated.find((x) => x.id == cost.id);
      if (cost.gl === DEPOSIT_GL && price && price.amount > 0) {
        rows.push(costRow(cost, price.amount));
      }
    });
  });
  return rows;
}

/** What the guest pays in the end: amount_due on newer backends. */
export function amountDue(prices: PricesType): number {
  return prices.amount_due ?? prices.total_costs.total_price;
}
