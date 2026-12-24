import React, { useContext, useEffect, useRef } from 'react';
import { HouseType } from '../../../types';
import { mountPlainNode } from '../../../_lib/plain_mount';
import { AppContext } from '../../AppContext';
import { useCurrency } from '../../CurrencyContext';
import BookingOrOption from '../formParts/BookingOrOption';
import { PossibleValues } from '../formParts/form_types';
import { PricesType } from './cost_types';
import { summaryPersons } from './cost_rows';
import { createStayCard, mountCostSummary } from './summaryView';
import type {
  BookingArticleLine,
  RefusedLine
} from '../../../_lib/article_extras';

interface Props {
  values: PossibleValues;
  house: HouseType;
  articles?: BookingArticleLine[];
  /** Reopens the calendar from the stay card. */
  onChangeDates?: () => void;
  /** Reports the latest price calculation (null while loading or failed). */
  onPrices?: (prices: PricesType | null) => void;
  /** Reports the article lines the price request refused. */
  onRefused?: (lines: RefusedLine[]) => void;
}

/** Lets the plain-DOM children lay out as direct children of `.bu-summary`. */
const SLOT_STYLE = { display: 'contents' } as const;

/**
 * React host for the plain-TS summary views. The booking/option choice has a
 * host of its own, which passes the booking form state on.
 */
function Summary({
  values,
  house,
  articles,
  onChangeDates,
  onPrices,
  onRefused
}: Props): React.JSX.Element {
  const stayRef = useRef<HTMLDivElement>(null);
  const costsRef = useRef<HTMLDivElement>(null);
  const onPricesRef = useRef(onPrices);
  const onRefusedRef = useRef(onRefused);
  const { portalCode, objectCode, locale, apiUrl } = useContext(AppContext);
  const { currency } = useCurrency();
  const persons = summaryPersons(values, house);

  useEffect(() => {
    onPricesRef.current = onPrices;
  }, [onPrices]);

  useEffect(() => {
    onRefusedRef.current = onRefused;
  }, [onRefused]);

  useEffect(
    () =>
      mountPlainNode(stayRef.current as HTMLDivElement, () =>
        createStayCard(house, values, onChangeDates)
      ),
    // locale: the card's labels and dates are translated when it is built.
    [house, values, onChangeDates, locale]
  );

  useEffect(
    () =>
      mountCostSummary(
        costsRef.current as HTMLDivElement,
        {
          apiUrl,
          locale,
          portalCode,
          objectCode,
          startsAt: values.arrivalDate.date,
          endsAt: values.departureDate.date,
          persons,
          currency,
          costs: values.costs,
          discount: Number(values.discount),
          discountCode: values.discount_code,
          cancelInsurance: Number(values.cancel_insurance),
          articles
        },
        {
          articles: house.articles,
          // onPrices is a callback prop; re-running on its identity would
          // refetch every render.
          onPrices: (prices) => onPricesRef.current?.(prices),
          onRefused: (lines) => onRefusedRef.current?.(lines)
        }
      ),
    // Only what the price request depends on; values and house as a whole
    // change identity on every form change.
    [
      apiUrl,
      locale,
      portalCode,
      objectCode,
      values.arrivalDate.date,
      values.departureDate.date,
      persons,
      currency,
      values.costs,
      values.discount,
      values.discount_code,
      values.cancel_insurance,
      articles,
      house.articles
    ]
  );

  return (
    <div className="bu-summary">
      <div ref={stayRef} style={SLOT_STYLE} />
      <BookingOrOption house={house} />
      <div ref={costsRef} style={SLOT_STYLE} />
    </div>
  );
}

export default Summary;
