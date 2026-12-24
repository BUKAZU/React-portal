import React from 'react';
import CostRow from './CostRow';
import CostSection from './CostSection';
import { t, formatNumber } from '../../../intl';
import { PricesType } from './cost_types';
import { depositRows, finalTotal } from './deposits';

interface Props {
  prices: PricesType;
}

function Totals({ prices }: Props): JSX.Element {
  const { currency } = prices;
  const deposits = depositRows(prices);
  const final = finalTotal(prices);
  return (
    <>
      <CostSection>
        <tr>
          <th
            style={{
              textAlign: 'left',
              textTransform: 'capitalize'
            }}
          >
            {t('total')}
          </th>
          <th className="price" style={{ fontSize: 18 }}>
            {formatNumber(prices.total_costs.sub_total, {
              style: 'currency',
              currency
            })}
          </th>
        </tr>
      </CostSection>
      {deposits.length > 0 && (
        <CostSection>
          {deposits.map((cost) => (
            <CostRow key={cost.id} {...cost} currency={currency} />
          ))}
        </CostSection>
      )}
      {final && (
        <CostSection>
          <tr>
            <th
              style={{
                textAlign: 'left',
                textTransform: 'capitalize'
              }}
            >
              {t(final.includesDeposit ? 'total_including_deposit' : 'total')}
            </th>
            <td className="price">
              {formatNumber(final.amount, { style: 'currency', currency })}
            </td>
          </tr>
        </CostSection>
      )}
    </>
  );
}

export default Totals;
