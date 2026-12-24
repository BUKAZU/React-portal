import { CostType, PricesType } from './cost_types';

/** General ledger code of the deposit. */
export const DEPOSIT_GL = '0120';

function depositsIn(costs: CostType[], totals: CostType[]): CostType[] {
  const rows: CostType[] = [];
  costs.forEach((cost) => {
    const price = totals.find((x) => x.id == cost.id);
    if (cost.gl === DEPOSIT_GL && price && price.amount > 0) {
      rows.push({ ...cost, amount: price.amount });
    }
  });
  return rows;
}

/** Deposit rows with a positive amount, required costs before optional ones. */
export function depositRows(prices: PricesType): CostType[] {
  const { required_costs, optional_costs } = prices.total_costs;
  return [
    ...depositsIn(prices.required_house_costs, required_costs.on_site),
    ...depositsIn(prices.required_house_costs, required_costs.not_on_site),
    ...depositsIn(prices.optional_house_costs, optional_costs.on_site),
    ...depositsIn(prices.optional_house_costs, optional_costs.not_on_site)
  ];
}
