import { t, formatNumber } from '../../../intl';
import { el } from '../../../_lib/dom';
import {
  differenceInCalendarDays,
  FormatIntl,
  LONG_DATE_FORMAT,
  Parse_EN_US
} from '../../../_lib/date_helper';
import {
  fetchPrice,
  PriceUnavailableError,
  type FetchPriceParams
} from '../../../_lib/price';
import { TrackEvent } from '../../../_lib/Tracking';
import { firstPriceUnavailable, firstQuote } from '../../../_lib/track_once';
import { createPersonsArray } from '../formParts/BookingHelpers';
import { createCurrencySelector } from '../../currencySelectorView';
import { arrowIcon, loadingIcon } from '../../icons/plain';
import type { CurrencyChoice } from '../../../_lib/currencies';
import type { BuDate, HouseType } from '../../../types';

/** What the stay price is requested for. */
export type StayPriceRequest = Pick<
  FetchPriceParams,
  | 'apiUrl'
  | 'locale'
  | 'portalCode'
  | 'objectCode'
  | 'startsAt'
  | 'endsAt'
  | 'currency'
> & { persons: number };

function priceBox(
  modifier: string,
  ...children: (Node | string)[]
): HTMLElement {
  return el('div', { class: `${modifier} bu-stay-price` }, ...children);
}

function errorBox(error: unknown): HTMLElement {
  return priceBox(
    'price-overview--build bu-stay-price-error',
    error instanceof PriceUnavailableError
      ? t('no_prices_available_for_period')
      : t('something_went_wrong_please_try_again')
  );
}

/**
 * Fetches the total price of the stay and renders it into `container`, with
 * a spinner until it arrives. Tracks the first quote and the first missing
 * price of each stay. The returned function cancels it: a late response is
 * then dropped and the container emptied.
 */
export function mountStayPrice(
  container: HTMLElement,
  request: StayPriceRequest
): () => void {
  let cancelled = false;
  const { portalCode, objectCode, locale, persons } = request;
  const stay = { arrival: request.startsAt, departure: request.endsAt };

  container.replaceChildren(
    priceBox('price-overview--build bu-stay-price-loading', loadingIcon())
  );

  fetchPrice(request).then(
    (price) => {
      if (cancelled) return;
      try {
        container.replaceChildren(
          priceBox(
            'price-overview--book',
            el(
              'div',
              { class: 'price bu-stay-price-value' },
              formatNumber(Math.round(price.total_price), {
                style: 'currency',
                currency: price.currency
              })
            ),
            el(
              'div',
              { class: 'bu-stay-price-hint' },
              t('based_on_one_person', { persons })
            )
          )
        );
      } catch (error) {
        // A response the price cannot be shown from: say so, do not track it.
        container.replaceChildren(errorBox(error));
        return;
      }
      if (firstQuote(objectCode, stay, persons)) {
        TrackEvent({
          house_code: objectCode,
          portal_code: portalCode,
          locale,
          interaction_type: 'quote_shown',
          interaction_info: {
            ...stay,
            persons,
            total_cents: Math.round(price.total_price * 100),
            currency: price.currency.toUpperCase()
          }
        });
      }
    },
    (error: unknown) => {
      if (cancelled) return;
      container.replaceChildren(errorBox(error));
      if (
        error instanceof PriceUnavailableError &&
        firstPriceUnavailable(objectCode, stay)
      ) {
        TrackEvent({
          house_code: objectCode,
          portal_code: portalCode,
          locale,
          interaction_type: 'price_unavailable',
          interaction_info: stay
        });
      }
    }
  );

  return () => {
    cancelled = true;
    container.replaceChildren();
  };
}

export interface StayBarProps {
  house: Pick<HouseType, 'house_type' | 'persons'>;
  arrivalDate: BuDate | null;
  departureDate: BuDate | null;
  /** The number to start with, such as the one a booking was started for. */
  persons?: number;
  /** Where the price comes from. */
  config: Pick<
    FetchPriceParams,
    'apiUrl' | 'locale' | 'portalCode' | 'objectCode'
  >;
  currency: CurrencyChoice;
  /** Clears the chosen dates. */
  onReset: () => void;
  /** Tells about a number of persons picked on the bar. */
  onPersons?: (persons: number) => void;
  /** Starts the booking with the chosen number of persons. */
  onStart: (persons: number) => void;
}

export interface StayBar {
  /** Redraws the bar; the price is only fetched again when its request changed. */
  update: (props: StayBarProps) => void;
  destroy: () => void;
}

/** Two persons, or fewer when the house sleeps fewer. */
export function defaultPersons(capacity: number): number {
  return capacity > 2 ? 2 : capacity;
}

function longDate(date: BuDate): string {
  return FormatIntl(Parse_EN_US(date.date), LONG_DATE_FORMAT);
}

/** An inline container whose children lay out as children of its parent. */
function region(): HTMLElement {
  return el('span', { style: 'display: contents;' });
}

/**
 * The stay bar under the calendar: arrival, departure, nights, persons, price
 * and Next. It is visible from the start (the empty slots say what to do) and
 * Next only enables once both dates are chosen. The number of persons is the
 * bar's own state, kept across updates.
 *
 * The bar is built once; updates change the existing elements in place, so a
 * focused control (e.g. the currency select that caused the update) keeps
 * its focus.
 */
export function mountStayBar(
  container: HTMLElement,
  initial: StayBarProps
): StayBar {
  let props = initial;
  let persons = Math.min(
    initial.persons || defaultPersons(initial.house.persons),
    initial.house.persons
  );
  let priceKey: string | null = null;
  let stopPrice: (() => void) | null = null;
  let capacity: number | null = null;
  let currencyKey: string | null = null;

  const arrivalLabel = el('span', { class: 'bu-stay-slot-label' });
  const arrivalValue = el('span', { class: 'bu-stay-slot-value' });
  const departureLabel = el('span', { class: 'bu-stay-slot-label' });
  const departureValue = el('span', { class: 'bu-stay-slot-value' });
  const nightsRegion = region();
  const personsLabel = el('span', { class: 'bu-visually-hidden' });
  const select = el('select', { class: 'calendar--picker--persons' });
  const currencyRegion = region();
  // Kept across updates, so a pending price is not refetched.
  const priceSlot = el('div', { style: 'display: contents;' });
  const clearRegion = region();
  const clear = el('button', {
    type: 'button',
    class: 'bu-link-button bu-stay-clear'
  });
  const nextLabel = document.createTextNode('');
  const next = el(
    'button',
    { type: 'button', class: 'button bu-stay-next' },
    nextLabel,
    arrowIcon()
  );

  select.addEventListener('change', () => {
    persons = Number(select.value);
    props.onPersons?.(persons);
    syncPrice();
  });
  clear.addEventListener('click', () => props.onReset());
  next.addEventListener('click', () => {
    if (props.arrivalDate && props.departureDate) props.onStart(persons);
  });

  container.replaceChildren(
    el(
      'div',
      { class: 'calendar--picker bu-stay-bar' },
      el(
        'div',
        { class: 'bu-stay-bar-dates' },
        el('div', { class: 'bu-stay-slot' }, arrivalLabel, arrivalValue),
        el(
          'span',
          { class: 'bu-stay-arrow', 'aria-hidden': 'true' },
          arrowIcon(18)
        ),
        el('div', { class: 'bu-stay-slot' }, departureLabel, departureValue),
        nightsRegion,
        el('label', { class: 'bu-stay-persons' }, personsLabel, select),
        currencyRegion
      ),
      el('div', { class: 'bu-stay-bar-actions' }, priceSlot, clearRegion, next)
    )
  );

  function syncPrice(): void {
    const { arrivalDate, departureDate, config, currency } = props;
    if (!arrivalDate || !departureDate) {
      stopPrice?.();
      stopPrice = null;
      priceKey = null;
      priceSlot.replaceChildren(
        el(
          'div',
          { class: 'bu-stay-price bu-empty' },
          el('div', { class: 'bu-stay-price-value' }, '—'),
          el('div', { class: 'bu-stay-price-hint' }, t('price_follows_dates'))
        )
      );
      return;
    }
    const request: StayPriceRequest = {
      ...config,
      startsAt: arrivalDate.date,
      endsAt: departureDate.date,
      persons,
      currency: currency.currency
    };
    const key = JSON.stringify(request);
    if (key === priceKey) return;
    stopPrice?.();
    priceKey = key;
    stopPrice = mountStayPrice(priceSlot, request);
  }

  function syncPersons(complete: boolean): void {
    const { house } = props;
    if (house.persons !== capacity) {
      capacity = house.persons;
      select.replaceChildren(
        ...createPersonsArray(house.persons).map((count) =>
          el('option', { value: String(count) }, `${count} ${t('persons')}`)
        )
      );
    }
    select.value = String(persons);
    select.disabled = !complete;
    personsLabel.textContent = t('persons');
  }

  function syncCurrency(): void {
    const { currency } = props;
    const key = `${currency.multiCurrency}:${currency.allowed.join(',')}`;
    if (key !== currencyKey) {
      currencyKey = key;
      const selector = createCurrencySelector({
        ...currency,
        // Always reach the latest setter, not the one this was built with.
        setCurrency: (code) => props.currency.setCurrency(code)
      });
      currencyRegion.replaceChildren(...(selector ? [selector] : []));
    }
    const current = currencyRegion.querySelector('select');
    if (current && currency.currency) current.value = currency.currency;
  }

  function render(): void {
    const { house, arrivalDate, departureDate } = props;
    const type = house.house_type;
    const complete = Boolean(arrivalDate && departureDate);

    arrivalLabel.textContent = t(`${type}.arrival`);
    arrivalValue.textContent = arrivalDate
      ? longDate(arrivalDate)
      : t(`${type}.pick_your_arrivaldate_in_the_calendar`);
    arrivalValue.classList.toggle('bu-empty', !arrivalDate);

    departureLabel.textContent = t(`${type}.departure`);
    departureValue.textContent = departureDate
      ? longDate(departureDate)
      : arrivalDate
        ? t(`${type}.pick_your_departure_in_the_calendar`)
        : '—';
    departureValue.classList.toggle('bu-empty', !departureDate);

    if (arrivalDate && departureDate) {
      const count = differenceInCalendarDays(
        Parse_EN_US(departureDate.date),
        Parse_EN_US(arrivalDate.date)
      );
      nightsRegion.replaceChildren(
        el('span', { class: 'bu-pill bu-stay-nights' }, t('nights', { count }))
      );
    } else if (arrivalDate) {
      nightsRegion.replaceChildren(
        el(
          'span',
          { class: 'bu-stay-nights bu-stay-nights-empty' },
          t('minimum_nights', { minimum: arrivalDate.min_nights })
        )
      );
    } else {
      nightsRegion.replaceChildren();
    }

    syncPersons(complete);
    syncCurrency();

    clear.textContent = t('clear_dates');
    clearRegion.replaceChildren(...(arrivalDate ? [clear] : []));

    nextLabel.textContent = t('calculate');
    next.disabled = !complete;

    syncPrice();
  }

  render();

  return {
    update(nextProps) {
      props = nextProps;
      render();
    },
    destroy() {
      stopPrice?.();
      stopPrice = null;
      container.replaceChildren();
    }
  };
}
