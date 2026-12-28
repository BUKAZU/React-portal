import { t } from '../../intl';
import { el } from '../../_lib/dom';
import {
  fetchPrice,
  PriceUnavailableError,
  type PriceResponse
} from '../../_lib/price';
import { reportError } from '../../_lib/sentry';
import { TrackEvent } from '../../_lib/Tracking';
import { firstPriceUnavailable } from '../../_lib/track_once';
import { whenChanged } from '../../_lib/when_changed';
import { loadingIcon } from '../icons/plain';
import type { HouseType } from '../../types';
import {
  createBookingStore,
  mountBookingForm,
  type BookingFormProps
} from './bookingFormView';
import type { FormStore } from './formParts/formStore';
import type { PlainView } from './formParts/keyedView';

/** The booking has its dates by now. */
export type BookingPageProps = Omit<
  BookingFormProps,
  'store' | 'house' | 'outdated' | 'problem'
>;

/** The accommodation of the answer, with the price the form works with. */
function pricedHouse(
  accommodation: HouseType,
  price: PriceResponse
): HouseType {
  return {
    ...accommodation,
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
  };
}

const toError = (reason: unknown): Error =>
  reason instanceof Error ? reason : new Error(String(reason));

/**
 * Asks the price of the stay and shows the booking form with it. The form
 * stays while other dates are priced, and also when they have no price, so
 * what the guest typed survives.
 */
export function mountBookingPage(
  container: HTMLElement,
  initial: BookingPageProps
): PlainView<BookingPageProps> {
  let props = initial;
  let house: HouseType | null = null;
  let error: Error | null = null;
  /** What the price is asked for, and what the house on the form was priced for. */
  let request = '';
  let pricedRequest = '';
  /** The booking of that request; choosing the same dates makes another one. */
  let asked = initial.booking;
  /** Only the answer to the latest request counts. */
  let run = 0;
  let form: PlainView<BookingFormProps> | null = null;
  /** Kept here, as another language builds the form anew. */
  let store: FormStore | null = null;
  const trackedStarts = new Set<string>();
  const whenScreenChanged = whenChanged();

  const problem = (): string =>
    t(
      error instanceof PriceUnavailableError
        ? 'no_prices_available_for_period'
        : 'something_went_wrong_please_try_again'
    );

  const formProps = (): BookingFormProps => ({
    ...props,
    store: store!,
    house: house!,
    outdated: pricedRequest !== request,
    problem: error && problem()
  });

  function closeForm(): void {
    form?.destroy();
    form = null;
  }

  function errorScreen(): HTMLElement {
    // Without the form there is no other way back to the map or calendar.
    const back = el(
      'button',
      { type: 'button', class: 'return-link bu-link-button' },
      t(props.pitch ? 'return_to_map' : 'return_to_calendar')
    );
    back.addEventListener('click', () => props.dispatch({ type: 'return' }));
    return el('div', {}, el('p', {}, problem()), back);
  }

  function draw(): void {
    const screen = house ? 'form' : error ? 'error' : 'loading';
    // The texts are translated when a screen is built.
    whenScreenChanged(
      [
        screen,
        props.config.locale,
        ...(screen === 'error' ? [error, !!props.pitch] : [null, null])
      ],
      () => {
        closeForm();
        if (screen === 'error') {
          container.replaceChildren(errorScreen());
        } else if (screen === 'loading') {
          container.replaceChildren(el('div', {}, loadingIcon()));
        } else {
          store ??= createBookingStore({ ...props, house: house! });
          form = mountBookingForm(container, formProps());
        }
      }
    );
    form?.update(formProps());
  }

  /**
   * Makes a change and draws it; tells whether that worked. A house the form
   * cannot be built from is dropped, so the next request starts clean. No
   * error boundary sees most of these errors.
   */
  function show(change: () => void = () => undefined): boolean {
    try {
      change();
      draw();
      return true;
    } catch (reason) {
      house = null;
      error = toError(reason);
      reportError(error);
      draw();
      return false;
    }
  }

  const fail = (reason: unknown): boolean =>
    show(() => {
      error = toError(reason);
    });

  function load(): void {
    const mine = ++run;
    const priced = request;
    const { config, currency, booking } = props;
    const { apiUrl, locale, portalCode, objectCode } = config;
    const { persons } = booking;
    const stay = {
      arrival: booking.arrivalDate!.date,
      departure: booking.departureDate!.date
    };
    const where = { house_code: objectCode, portal_code: portalCode, locale };

    /**
     * Tracked from the price response: a re-fetch for another currency, or a
     * return to earlier dates, is the same stay and counts once.
     */
    function trackStart(): void {
      const key = `${objectCode}:${stay.arrival}:${stay.departure}`;
      if (trackedStarts.has(key)) return;
      trackedStarts.add(key);
      TrackEvent({
        ...where,
        interaction_type: 'booking_started',
        interaction_info: { ...stay, persons }
      });
    }

    error = null;
    fetchPrice({
      apiUrl,
      locale,
      portalCode,
      objectCode,
      startsAt: stay.arrival,
      endsAt: stay.departure,
      // The map quotes the price for its persons; quote the same here. The
      // calendar offers 0, which is no party to quote for: the form asks for
      // at least one adult.
      persons: persons || undefined,
      currency,
      includeAccommodation: true
    }).then(
      (price) => {
        if (mine !== run) return;
        const { accommodation } = price;
        if (!accommodation) {
          fail(new Error('Price response lacks the accommodation'));
          return;
        }
        const shown = show(() => {
          house = pricedHouse(accommodation, price);
          pricedRequest = priced;
          error = null;
        });
        if (shown) trackStart();
      },
      (reason: unknown) => {
        if (mine !== run) return;
        fail(reason);
        if (
          reason instanceof PriceUnavailableError &&
          firstPriceUnavailable(objectCode, stay)
        ) {
          TrackEvent({
            ...where,
            interaction_type: 'price_unavailable',
            interaction_info: stay
          });
        }
      }
    );
  }

  function sync(): void {
    // The stay is taken by now, so asking its price again could only fail: the
    // booked form stays as it is.
    if (store?.session.booked()) return;
    const { config, currency, booking } = props;
    const next = JSON.stringify([
      config.apiUrl,
      config.locale,
      config.portalCode,
      config.objectCode,
      booking.arrivalDate!.date,
      booking.departureDate!.date,
      booking.persons,
      currency
    ]);
    // After an error the guest can choose the same dates to try again.
    if (next !== request || (error && booking !== asked)) {
      request = next;
      asked = booking;
      load();
    }
    show();
  }
  sync();

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      run += 1;
      closeForm();
      container.replaceChildren();
    }
  };
}
