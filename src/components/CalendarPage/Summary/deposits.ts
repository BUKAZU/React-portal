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

/** Article lines that are paid with the booking, or those paid at the location. */
export function articleCosts(
  prices: PricesType,
  onSite: boolean
): NonNullable<PricesType['article_costs']> {
  return (prices.article_costs ?? []).filter(
    (cost) => Boolean(cost.on_site) === onSite
  );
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

export type FinalTotal = {
  amount: number;
  /** True only when the backend's amount_due is known to include a deposit. */
  includesDeposit: boolean;
};

/**
 * The second total of the booking summary, or null when it would only repeat
 * the sub total. Older backends send no amount_due; their total_price does not
 * include the deposit, so it is not labelled as such.
 */
export function finalTotal(prices: PricesType): FinalTotal | null {
  const amount = prices.amount_due ?? prices.total_costs.total_price;
  if (amount === prices.total_costs.sub_total) return null;
  return {
    amount,
    includesDeposit:
      prices.amount_due !== undefined &&
      (depositRows(prices).length > 0 ||
        articleCosts(prices, false).some((cost) => cost.deposit > 0))
  };
}
