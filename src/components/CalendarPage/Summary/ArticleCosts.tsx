import React from 'react';
import { formatNumber, t } from '../../../intl';
import type { Article } from '../../../_lib/articles';
import { isWholeStay, nightlyAmount } from '../../../_lib/article_extras';
import { periodLabel } from '../../ArticlesPage/shared';
import { PricesType } from './cost_types';

type ArticleCost = NonNullable<PricesType['article_costs']>[number];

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
  const money = (amount: number): string =>
    formatNumber(amount, { style: 'currency', currency: prices.currency });

  /** What the line covers: its times, or the whole stay. */
  function period(cost: ArticleCost): React.ReactElement | null {
    const article = articles.find((item) => item.code === cost.code);
    if (article && isWholeStay(article)) {
      const nights = prices.nights ?? 0;
      return (
        <small className="bu-cost-period">
          {article.stay_price_basis === 'per_night' && nights > 0
            ? t('stay_nights_times', {
                count: nights,
                amount: money(
                  nightlyAmount(
                    cost.unit_price,
                    cost.amount,
                    cost.quantity,
                    nights
                  )
                )
              })
            : t('for_whole_stay')}
        </small>
      );
    }
    if (!cost.starts_at || !cost.ends_at) return null;
    return (
      <small className="bu-cost-period">
        {periodLabel(cost.starts_at, cost.ends_at, article?.time_zone ?? 'UTC')}
      </small>
    );
  }

  return (
    <div className="costs-section">
      <table>
        <tbody>
          {prices.article_costs.map((cost, index) => (
            <tr key={`${cost.code}-${index}`}>
              <td>
                {cost.quantity} × {cost.name}
                {period(cost)}
              </td>
              <td className="price">{money(cost.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
