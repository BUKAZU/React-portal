import React from 'react';
import CostRow from './CostRow';
import CostSection from './CostSection';
import { t, formatNumber } from '../../../intl';
import { PricesType } from './cost_types';
import { depositRows } from './deposits';

interface Props {
  prices: PricesType;
}

function Totals({ prices }: Props): JSX.Element {
  const { currency } = prices;
  const deposits = depositRows(prices);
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
        <>
          <CostSection>
            {deposits.map((cost) => (
              <CostRow key={cost.id} {...cost} currency={currency} />
            ))}
          </CostSection>
          <CostSection>
            <tr>
              <th
                style={{
                  textAlign: 'left',
                  textTransform: 'capitalize'
                }}
              >
                {t('total_including_deposit')}
              </th>
              <td className="price">
                {formatNumber(
                  prices.amount_due ?? prices.total_costs.total_price,
                  {
                    style: 'currency',
                    currency
                  }
                )}
              </td>
            </tr>
          </CostSection>
        </>
      )}
    </>
  );
}

export default Totals;
