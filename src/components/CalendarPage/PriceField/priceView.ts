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
import { createCurrencySelector } from '../../currencySelector';
import { arrowIcon, loadingIcon } from '../../icons/plain';
import type { CurrencyContextValue } from '../../CurrencyContext';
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
  /** Where the price comes from. */
  config: Pick<
    FetchPriceParams,
    'apiUrl' | 'locale' | 'portalCode' | 'objectCode'
  >;
  currency: CurrencyContextValue;
  /** Clears the chosen dates. */
  onReset: () => void;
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

function slot(label: string, value: string, empty: boolean): HTMLElement {
  return el(
    'div',
    { class: 'bu-stay-slot' },
    el('span', { class: 'bu-stay-slot-label' }, label),
    el(
      'span',
      { class: `bu-stay-slot-value${empty ? ' bu-empty' : ''}` },
      value
    )
  );
}

function longDate(date: BuDate): string {
  return FormatIntl(Parse_EN_US(date.date), LONG_DATE_FORMAT);
}

/**
 * The stay bar under the calendar: arrival, departure, nights, persons, price
 * and Next. It is visible from the start (the empty slots say what to do) and
 * Next only enables once both dates are chosen. The number of persons is the
 * bar's own state, kept across updates.
 */
export function mountStayBar(
  container: HTMLElement,
  initial: StayBarProps
): StayBar {
  let props = initial;
  let persons = defaultPersons(initial.house.persons);
  let priceKey: string | null = null;
  let stopPrice: (() => void) | null = null;
  // Kept across redraws, so a pending price is not refetched.
  const priceSlot = el('div', { style: 'display: contents;' });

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

  function render(): void {
    const { house, arrivalDate, departureDate, onReset, onStart } = props;
    const type = house.house_type;
    const complete = Boolean(arrivalDate && departureDate);

    let nights: HTMLElement | null = null;
    if (arrivalDate && departureDate) {
      const count = differenceInCalendarDays(
        Parse_EN_US(departureDate.date),
        Parse_EN_US(arrivalDate.date)
      );
      nights = el(
        'span',
        { class: 'bu-pill bu-stay-nights' },
        t('nights', { count })
      );
    } else if (arrivalDate) {
      nights = el(
        'span',
        { class: 'bu-stay-nights bu-stay-nights-empty' },
        t('minimum_nights', { minimum: arrivalDate.min_nights })
      );
    }

    const select = el(
      'select',
      { class: 'calendar--picker--persons', disabled: !complete },
      ...createPersonsArray(house.persons).map((count) =>
        el('option', { value: String(count) }, `${count} ${t('persons')}`)
      )
    );
    select.value = String(persons);
    select.addEventListener('change', () => {
      persons = Number(select.value);
      syncPrice();
    });

    let clear: HTMLElement | null = null;
    if (arrivalDate) {
      clear = el(
        'button',
        { type: 'button', class: 'bu-link-button bu-stay-clear' },
        t('clear_dates')
      );
      clear.addEventListener('click', onReset);
    }

    const next = el(
      'button',
      { type: 'button', class: 'button bu-stay-next', disabled: !complete },
      t('calculate'),
      arrowIcon()
    );
    next.addEventListener('click', () => {
      if (props.arrivalDate && props.departureDate) onStart(persons);
    });

    const arrow = el(
      'span',
      { class: 'bu-stay-arrow', 'aria-hidden': 'true' },
      arrowIcon(18)
    );

    container.replaceChildren(
      el(
        'div',
        { class: 'calendar--picker bu-stay-bar' },
        el(
          'div',
          { class: 'bu-stay-bar-dates' },
          slot(
            t(`${type}.arrival`),
            arrivalDate
              ? longDate(arrivalDate)
              : t(`${type}.pick_your_arrivaldate_in_the_calendar`),
            !arrivalDate
          ),
          arrow,
          slot(
            t(`${type}.departure`),
            departureDate
              ? longDate(departureDate)
              : arrivalDate
                ? t(`${type}.pick_your_departure_in_the_calendar`)
                : '—',
            !departureDate
          ),
          nights,
          el(
            'label',
            { class: 'bu-stay-persons' },
            el('span', { class: 'bu-visually-hidden' }, t('persons')),
            select
          ),
          createCurrencySelector(props.currency)
        ),
        el('div', { class: 'bu-stay-bar-actions' }, priceSlot, clear, next)
      )
    );
    syncPrice();
  }

  render();

  return {
    update(next) {
      props = next;
      render();
    },
    destroy() {
      stopPrice?.();
      stopPrice = null;
      container.replaceChildren();
    }
  };
}
