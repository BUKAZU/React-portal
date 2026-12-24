import { CostType, PricesType } from './cost_types';

/** General ledger code of the deposit, which is shown in the totals instead. */
export const DEPOSIT_GL = '0120';

/** A cost row to show in the on-site section of the booking summary. */
export type OnSiteRow = CostType & { forceMethod?: boolean };

function isOnSite(cost: CostType): boolean {
  return cost.on_site && cost.gl !== DEPOSIT_GL;
}

/** Required costs paid on site, with the amount the price request calculated. */
export function requiredOnSiteRows(prices: PricesType): OnSiteRow[] {
  const { on_site } = prices.total_costs.required_costs;
  return prices.required_house_costs.filter(isOnSite).map((cost) => {
    if (cost.method === 'none') return cost;
    const amount = on_site.find((x) => x.id == cost.id)?.amount ?? 0;
    return { ...cost, amount };
  });
}

/** Optional costs paid on site that the guest selected. */
export function optionalOnSiteRows(prices: PricesType): OnSiteRow[] {
  const { on_site } = prices.total_costs.optional_costs;
  const rows: OnSiteRow[] = [];
  prices.optional_house_costs.filter(isOnSite).forEach((cost) => {
    const selected = on_site?.find((x) => x.id == cost.id);
    if (cost.method === 'none') {
      rows.push(cost);
    } else if (cost.method === 'on_site') {
      if ((selected?.nr_of_items ?? 0) > 0) {
        rows.push({ ...cost, forceMethod: true });
      }
    } else {
      const amount = selected?.amount ?? 0;
      if (amount > 0) rows.push({ ...cost, amount });
    }
  });
  return rows;
}

/** Every row of the on-site section; empty when the section has nothing to show. */
export function onSiteRows(prices: PricesType): OnSiteRow[] {
  return [...requiredOnSiteRows(prices), ...optionalOnSiteRows(prices)];
}
