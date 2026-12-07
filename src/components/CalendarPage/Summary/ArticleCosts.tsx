import React from 'react';
import { formatNumber } from '../../../intl';
import type { Article } from '../../../_lib/articles';
import { periodLabel } from '../../ArticlesPage/shared';
import { PricesType } from './cost_types';

interface Props {
  prices: PricesType;
  /** The house's articles, for their time zones. */
  articles?: Article[];
}

/** The articles booked with the stay, as priced by the API, with their times. */
export default function ArticleCosts({
  prices,
  articles = []
}: Props): JSX.Element | null {
  if (!prices.article_costs?.length) return null;

  return (
    <div className="costs-section">
      <table>
        <tbody>
          {prices.article_costs.map((cost, index) => (
            <tr key={`${cost.code}-${index}`}>
              <td>
                {cost.quantity} × {cost.name}
                {cost.starts_at && cost.ends_at && (
                  <small className="bu-cost-period">
                    {periodLabel(
                      cost.starts_at,
                      cost.ends_at,
                      articles.find((article) => article.code === cost.code)
                        ?.time_zone ?? 'UTC'
                    )}
                  </small>
                )}
              </td>
              <td className="price">
                {formatNumber(cost.amount, {
                  style: 'currency',
                  currency: prices.currency
                })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
