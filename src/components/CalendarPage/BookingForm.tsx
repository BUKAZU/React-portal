import React, { useContext, useEffect, useRef, useState } from 'react';
import Loading from '../icons/loading.svg';
import FormCreator from './FormCreator';
import { fetchPrice, PriceUnavailableError } from '../../_lib/price';
import { t } from '../../intl';
import { AppContext } from '../AppContext';
import { useCurrency } from '../CurrencyContext';
import {
  CalendarContext,
  CalendarContextDispatch
} from './CalendarParts/CalendarContext';
import { PitchContext } from './PitchContext';
import { TrackEvent } from '../../_lib/Tracking';
import { firstPriceUnavailable } from '../../_lib/track_once';
import type { AppPortalSite } from '../loadPortalSite';
import type { HouseType } from '../../types';

interface Props {
  portalSite: AppPortalSite;
}

function BookingForm({ portalSite }: Props): JSX.Element {
  const { portalCode, objectCode, locale, apiUrl } = useContext(AppContext);
  const { currency } = useCurrency();
  const { arrivalDate, departureDate, persons } = useContext(CalendarContext);
  const dispatch = useContext(CalendarContextDispatch);
  const pitch = useContext(PitchContext);

  const [house, setHouse] = useState<HouseType | null>(null);
  // What the price is asked for, and what the house on the form was priced for.
  const request = JSON.stringify([
    apiUrl,
    locale,
    portalCode,
    objectCode,
    arrivalDate!.date,
    departureDate!.date,
    persons,
    currency
  ]);
  const [pricedRequest, setPricedRequest] = useState('');
  const [priceError, setPriceError] = useState<Error | null>(null);
  const trackedStarts = useRef(new Set<string>());

  // The previous house stays mounted while the dates change from the form, so
  // what the visitor typed survives the refetch.
  useEffect(() => {
    let cancelled = false;
    setPriceError(null);

    const stay = { arrival: arrivalDate!.date, departure: departureDate!.date };
    // Tracked from the price response: a re-fetch for another currency, or a
    // return to earlier dates, is the same stay and counts once.
    const firstStart = () => {
      const key = `${objectCode}:${stay.arrival}:${stay.departure}`;
      if (trackedStarts.current.has(key)) return false;
      trackedStarts.current.add(key);
      return true;
    };
    const where = { house_code: objectCode, portal_code: portalCode, locale };

    fetchPrice({
      apiUrl,
      locale,
      portalCode,
      objectCode,
      startsAt: arrivalDate!.date,
      endsAt: departureDate!.date,
      // The map quotes the price for its persons; quote the same here. The
      // calendar offers 0, which is no party to quote for: the form asks for
      // at least one adult.
      persons: persons || undefined,
      currency,
      includeAccommodation: true
    })
      .then((price) => {
        if (cancelled) return;
        if (!price.accommodation) {
          setPriceError(new Error('Price response lacks the accommodation'));
          return;
        }
        if (firstStart()) {
          TrackEvent({
            ...where,
            interaction_type: 'booking_started',
            interaction_info: { ...stay, persons }
          });
        }
        setPricedRequest(request);
        setHouse({
          ...price.accommodation,
          booking_price: {
            total_price: price.total_price,
            currency: price.currency,
            arrival_time: price.arrival_time,
            departure_time: price.departure_time,
            optional_house_costs: price.optional_house_costs.map((cost) => ({
              id: String(cost.id),
              name: cost.name,
              method: cost.method,
              max_available: cost.max_available,
              amount: cost.amount,
              method_name: cost.method_name,
              description: cost.description
            }))
          }
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPriceError(err instanceof Error ? err : new Error(String(err)));
        if (
          err instanceof PriceUnavailableError &&
          firstPriceUnavailable(objectCode, stay)
        ) {
          TrackEvent({
            ...where,
            interaction_type: 'price_unavailable',
            interaction_info: stay
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    apiUrl,
    locale,
    portalCode,
    objectCode,
    arrivalDate,
    departureDate,
    persons,
    currency,
    request
  ]);

  if (!house && !priceError)
    return (
      <div>
        <Loading />
      </div>
    );
  if (priceError || !house) {
    return (
      <div>
        <p>
          {priceError instanceof PriceUnavailableError
            ? t('no_prices_available_for_period')
            : t('something_went_wrong_please_try_again')}
        </p>
        {/* Without the form there is no other way back to the map or calendar. */}
        <button
          type="button"
          className="return-link bu-link-button"
          onClick={() => dispatch({ type: 'return' })}
        >
          {t(pitch ? 'return_to_map' : 'return_to_calendar')}
        </button>
      </div>
    );
  }
  return (
    <FormCreator
      house={house}
      outdated={pricedRequest !== request}
      PortalSite={portalSite}
    />
  );
}

export default BookingForm;
