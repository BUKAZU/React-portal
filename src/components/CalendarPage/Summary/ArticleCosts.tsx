import React from 'react';
import CostRow from './CostRow';
import { PricesType } from './cost_types';

/** The articles booked with the stay, as priced by the API. */
export default function ArticleCosts({
  prices
}: {
  prices: PricesType;
}): JSX.Element | null {
  if (!prices.article_costs?.length) return null;

  return (
    <div className="costs-section">
      <table>
        <tbody>
          {prices.article_costs.map((cost, index) => (
            <CostRow
              key={`${cost.code}-${index}`}
              name={`${cost.quantity} × ${cost.name}`}
              amount={cost.amount}
              currency={prices.currency}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
