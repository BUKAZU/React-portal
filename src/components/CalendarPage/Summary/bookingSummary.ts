import { el } from '../../../_lib/dom';
import { whenChanged } from '../../../_lib/when_changed';
import type { HouseType } from '../../../types';
import type {
  BookingArticleLine,
  RefusedLine
} from '../../../_lib/article_extras';
import { mountBookingOrOption } from '../formParts/bookingOrOptionView';
import type { FormState } from '../formParts/formState';
import type { PlainView } from '../formParts/keyedView';
import { summaryPersons } from './cost_rows';
import type { PricesType } from './cost_types';
import {
  createStayCard,
  mountCostSummary,
  type PriceRequest
} from './summaryView';

export interface BookingSummaryProps {
  form: FormState;
  house: HouseType;
  config: Pick<PriceRequest, 'apiUrl' | 'locale' | 'portalCode' | 'objectCode'>;
  currency: string | undefined;
  articles: BookingArticleLine[];
  /** Reopens the calendar from the stay card. */
  onChangeDates: () => void;
  /** Reports the latest price calculation (null when it failed). */
  onPrices: (prices: PricesType | null) => void;
  /** Reports the article lines the price request refused. */
  onRefused: (lines: RefusedLine[]) => void;
}

/** The stay, the choice between booking and option, and what it costs. */
export function mountBookingSummary(
  container: HTMLElement,
  initial: BookingSummaryProps
): PlainView<BookingSummaryProps> {
  let props = initial;
  let cancelCosts = (): void => undefined;
  const slot = (): HTMLElement => el('div', { style: 'display: contents;' });
  const stay = slot();
  const choice = slot();
  const costs = slot();
  container.replaceChildren(
    el('div', { class: 'bu-summary' }, stay, choice, costs)
  );
  const bookingOrOption = mountBookingOrOption(choice, initial);
  const whenStayChanged = whenChanged();
  const whenRequestChanged = whenChanged();

  function sync(): void {
    const { house, form, config, currency, articles } = props;
    const { values } = form;
    const { apiUrl, locale, portalCode, objectCode } = config;
    const persons = summaryPersons(values, house);

    whenStayChanged(
      [house, values.arrivalDate, values.departureDate, values.persons],
      () =>
        stay.replaceChildren(
          createStayCard(house, values, () => props.onChangeDates())
        )
    );
    bookingOrOption.update({ house, form });
    // Only what the price depends on: values and house as a whole are new
    // objects after every change.
    whenRequestChanged(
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
      ],
      () => {
        cancelCosts();
        cancelCosts = mountCostSummary(
          costs,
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
            onPrices: (prices) => props.onPrices(prices),
            onRefused: (lines) => props.onRefused(lines)
          }
        );
      }
    );
  }
  sync();

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      cancelCosts();
      bookingOrOption.destroy();
      container.replaceChildren();
    }
  };
}
