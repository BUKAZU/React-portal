import React from 'react';
import CostRow from './CostRow';
import { PricesType } from './cost_types';
import { optionalOnSiteRows } from './on_site_costs';

interface Props {
  prices: PricesType;
}

export default function OptionalOnSite({ prices }: Props): JSX.Element {
  return (
    <>
      {optionalOnSiteRows(prices).map((cost) => (
        <CostRow key={cost.id} {...cost} currency={prices.currency} />
      ))}
    </>
  );
}
