import React from 'react';
import CostRow from './CostRow';
import OptionalOnSite from './OptionalOnSite';
import { t } from '../../../intl';
import { PricesType } from './cost_types';
import { onSiteRows, requiredOnSiteRows } from './on_site_costs';

interface Props {
  prices: PricesType;
}

export default function OnSite({ prices }: Props): JSX.Element | null {
  if (onSiteRows(prices).length === 0) return null;

  return (
    <div className="costs-section">
      <strong>{t('costs_on_site')}</strong>
      <table>
        <tbody>
          {requiredOnSiteRows(prices).map((cost) => (
            <CostRow key={cost.id} {...cost} currency={prices.currency} />
          ))}
          <OptionalOnSite prices={prices} />
        </tbody>
      </table>
    </div>
  );
}
