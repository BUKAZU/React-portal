import { t, formatNumber } from '../../../intl';
import { el } from '../../../_lib/dom';
import {
  differenceInCalendarDays,
  FormatIntl,
  Parse_EN_US
} from '../../../_lib/date_helper';
import { responsiveImage } from '../../../_lib/responsive_image';
import { fetchPrice, PriceUnavailableError } from '../../../_lib/price';
import type { Article } from '../../../_lib/articles';
import {
  ArticleRefusedError,
  isWholeStay,
  nightlyAmount,
  type RefusedLine
} from '../../../_lib/article_extras';
import { periodLabel } from '../../ArticlesPage/shared';
import { createModal } from '../../Modal/modal';
import { calendarIcon, imageIcon, infoIcon } from '../../icons/plain';
import type { HouseType } from '../../../types';
import type { PossibleValues } from '../formParts/form_types';
import type { PricesType } from './cost_types';
import { articleCosts, finalTotal } from './deposits';
import {
  depositRows,
  insuranceAndRequiredRows,
  onSiteCostRows,
  optionalNotOnSiteRows,
  rentRows,
  type CostRowData
} from './cost_rows';

type ArticleCost = NonNullable<PricesType['article_costs']>[number];
export type PriceRequest = Parameters<typeof fetchPrice>[0];

const SHORT_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short'
};

const TOTAL_LABEL_STYLE = 'text-align: left; text-transform: capitalize;';

function money(amount: number, currency: string): string {
  return formatNumber(amount, { style: 'currency', currency });
}

/** One `<tr>` of a cost section: the name, and the amount or the method. */
export function costRow(row: CostRowData, currency = 'EUR'): HTMLElement {
  const { name, amount, formatName, method_name, forceMethod, description } =
    row;
  const price =
    amount && amount > 0
      ? [
          money(amount, currency),
          forceMethod && method_name ? ` ${method_name}` : ''
        ].join('')
      : (method_name ?? '');

  return el(
    'tr',
    {},
    el(
      'td',
      {},
      formatName ? t(name) : name,
      description &&
        el(
          'span',
          { style: 'padding: 0 0 0 8px;' },
          createModal({
            trigger: infoIcon(),
            content: el('p', {}, description)
          })
        )
    ),
    el('td', { class: 'price' }, price)
  );
}

/** A `.costs-section` table with the given rows. */
export function costSection(rows: Node[], heading?: string): HTMLDivElement {
  return el(
    'div',
    { class: 'costs-section' },
    heading && el('strong', {}, heading),
    el('table', {}, el('tbody', {}, ...rows))
  );
}

function rowsSection(rows: CostRowData[], currency: string): HTMLDivElement {
  return costSection(rows.map((row) => costRow(row, currency)));
}

/** What an article line covers: its times, or the whole stay. */
function articlePeriod(
  cost: ArticleCost,
  prices: PricesType,
  articles: Article[]
): HTMLElement | null {
  const article = articles.find((item) => item.code === cost.code);
  if (article && isWholeStay(article)) {
    const nights = prices.nights ?? 0;
    return el(
      'small',
      { class: 'bu-cost-period' },
      article.stay_price_basis === 'per_night' && nights > 0
        ? t('stay_nights_times', {
            count: nights,
            amount: money(
              nightlyAmount(
                cost.unit_price,
                cost.amount,
                cost.quantity,
                nights
              ),
              prices.currency
            )
          })
        : t('for_whole_stay')
    );
  }
  if (!cost.starts_at || !cost.ends_at) return null;
  return el(
    'small',
    { class: 'bu-cost-period' },
    periodLabel(cost.starts_at, cost.ends_at, article?.time_zone ?? 'UTC')
  );
}

function articleRows(
  costs: ArticleCost[],
  prices: PricesType,
  articles: Article[]
): HTMLElement[] {
  return costs.map((cost) =>
    el(
      'tr',
      {},
      el(
        'td',
        {},
        `${cost.quantity} × ${cost.name}`,
        articlePeriod(cost, prices, articles)
      ),
      el('td', { class: 'price' }, money(cost.amount, prices.currency))
    )
  );
}

/** The deposits of article lines, named after the line they belong to. */
function articleDepositRows(costs: ArticleCost[]): CostRowData[] {
  return costs
    .filter((cost) => cost.deposit > 0)
    .map((cost) => ({
      name: `${t('deposit')}: ${cost.quantity} × ${cost.name}`,
      amount: cost.deposit
    }));
}

/**
 * The articles paid with the booking, or null when there are none. Those paid
 * at the location are listed with the other costs on site.
 */
export function articleCostsSection(
  prices: PricesType,
  articles: Article[] = []
): HTMLDivElement | null {
  const costs = articleCosts(prices, false);
  if (!costs.length) return null;
  return costSection(articleRows(costs, prices, articles));
}

/** The costs paid at the location, articles and their deposits included. */
function onSiteSection(
  prices: PricesType,
  articles: Article[]
): HTMLDivElement | null {
  const costs = articleCosts(prices, true);
  const rows = [
    ...onSiteCostRows(prices).map((row) => costRow(row, prices.currency)),
    ...articleRows(costs, prices, articles),
    ...articleDepositRows(costs).map((row) => costRow(row, prices.currency))
  ];
  return rows.length ? costSection(rows, t('costs_on_site')) : null;
}

/**
 * The sub total, the deposits when there are any, and what the guest pays in
 * the end when it differs from the sub total.
 */
export function totalsSections(prices: PricesType): HTMLDivElement[] {
  const { currency } = prices;
  const deposits = [
    ...depositRows(prices),
    ...articleDepositRows(articleCosts(prices, false))
  ];
  const final = finalTotal(prices);
  const label = (id: string): HTMLElement =>
    el('th', { style: TOTAL_LABEL_STYLE }, t(id));
  const sections = [
    costSection([
      el(
        'tr',
        {},
        label('total'),
        el(
          'th',
          { class: 'price', style: 'font-size: 18px;' },
          money(prices.total_costs.sub_total, currency)
        )
      )
    ])
  ];
  if (deposits.length > 0) sections.push(rowsSection(deposits, currency));
  if (final) {
    sections.push(
      costSection([
        el(
          'tr',
          {},
          label(final.includesDeposit ? 'total_including_deposit' : 'total'),
          el('td', { class: 'price' }, money(final.amount, currency))
        )
      ])
    );
  }
  return sections;
}

/** Every cost section of the summary, in display order. */
export function createCostBreakdown(
  prices: PricesType,
  articles: Article[] = []
): DocumentFragment {
  const { currency } = prices;
  const fragment = document.createDocumentFragment();
  fragment.append(
    ...[
      rowsSection(rentRows(prices), currency),
      rowsSection(insuranceAndRequiredRows(prices), currency),
      rowsSection(optionalNotOnSiteRows(prices), currency),
      articleCostsSection(prices, articles),
      onSiteSection(prices, articles),
      ...totalsSections(prices)
    ].filter((node): node is HTMLDivElement => node !== null)
  );
  return fragment;
}

/** The accommodation and the chosen stay at the top of the summary column. */
export function createStayCard(
  house: HouseType,
  values: PossibleValues,
  onChangeDates?: () => void
): HTMLElement {
  const image = responsiveImage(house.image_url, house.image_urls, '72px');
  const { arrivalDate, departureDate } = values;
  const arrival = Parse_EN_US(arrivalDate.date);
  const departure = Parse_EN_US(departureDate.date);
  const nights = differenceInCalendarDays(departure, arrival);
  // Dates picked on the campground map carry no times; the price has them too.
  const arrivalTime =
    arrivalDate.arrival_time_from && arrivalDate.arrival_time_to
      ? `${arrivalDate.arrival_time_from} - ${arrivalDate.arrival_time_to}`
      : house.booking_price?.arrival_time;
  const departureTime =
    departureDate.departure_time || house.booking_price?.departure_time;
  const times = [
    arrivalTime ? `${t(`${house.house_type}.arrival`)} ${arrivalTime}` : null,
    departureTime
      ? `${t(`${house.house_type}.departure`)} ${departureTime}`
      : null
  ].filter((time): time is string => time !== null);

  let changeDates: HTMLElement | null = null;
  if (onChangeDates) {
    changeDates = el(
      'button',
      { type: 'button', class: 'bu-link-button' },
      t('change_dates')
    );
    changeDates.addEventListener('click', onChangeDates);
  }

  return el(
    'div',
    { class: 'house-details bu-stay-card' },
    el('h2', { class: 'bu-visually-hidden' }, t('booking_details')),
    el(
      'div',
      { class: 'bu-stay-card-house' },
      image
        ? el('img', {
            src: image.src,
            srcset: image.srcset,
            sizes: image.sizes,
            decoding: 'async',
            alt: '',
            class: 'bu-stay-card-image'
          })
        : el(
            'div',
            { class: 'bu-stay-card-image bu-stay-card-placeholder' },
            imageIcon()
          ),
      el('div', { class: 'bu-stay-card-name' }, house.name)
    ),
    el(
      'div',
      { class: 'bu-stay-card-dates' },
      el(
        'div',
        { class: 'bu-stay-card-row' },
        el(
          'span',
          { class: 'bu-stay-card-range' },
          calendarIcon(),
          `${FormatIntl(arrival, SHORT_DATE_FORMAT)} → ${FormatIntl(departure, SHORT_DATE_FORMAT)}`
        ),
        changeDates
      ),
      el(
        'div',
        { class: 'bu-stay-card-meta' },
        el('span', {}, t('nights', { count: nights })),
        el('span', {}, `${values.persons} ${t('persons')}`)
      ),
      times.length > 0 &&
        el(
          'div',
          { class: 'bu-stay-card-meta' },
          ...times.map((time) => el('span', {}, time))
        )
    )
  );
}

interface CostSummaryOptions {
  /** The house's articles, for their time zones and price basis. */
  articles?: Article[];
  /** Reports the latest price calculation (null when it failed). */
  onPrices?: (prices: PricesType | null) => void;
  /** Reports the article lines that stand in the way of a price. */
  onRefused?: (lines: RefusedLine[]) => void;
}

/**
 * Fetches the price and renders the cost breakdown into `container`. The
 * first time it shows a loading text; when the container already shows a
 * breakdown, that stays on screen, marked busy, until the new one is in, so
 * the summary keeps its size while the guest changes the booking.
 *
 * The returned function cancels it: a late response is then dropped. The
 * content is left in place for the next call to keep on screen.
 */
export function mountCostSummary(
  container: HTMLElement,
  request: PriceRequest,
  { articles, onPrices, onRefused }: CostSummaryOptions = {}
): () => void {
  let cancelled = false;
  if (container.querySelector('.costs-section')) {
    container.setAttribute('aria-busy', 'true');
  } else {
    container.replaceChildren(el('span', {}, 'Loading...'));
  }

  function show(content: Node): void {
    container.removeAttribute('aria-busy');
    container.replaceChildren(content);
  }

  function showError(error: unknown): void {
    show(
      el(
        'div',
        {},
        error instanceof PriceUnavailableError
          ? t('no_prices_available_for_period')
          : error instanceof ArticleRefusedError
            ? error.message
            : String(error)
      )
    );
    onPrices?.(null);
    if (error instanceof ArticleRefusedError) onRefused?.(error.lines);
  }

  fetchPrice(request).then(
    (prices) => {
      if (cancelled) return;
      let breakdown: DocumentFragment;
      try {
        breakdown = createCostBreakdown(prices, articles);
      } catch (error) {
        // A price payload the breakdown cannot draw is shown as an error, not
        // left on the loading text.
        showError(error);
        return;
      }
      show(breakdown);
      onPrices?.(prices);
    },
    (error: unknown) => {
      if (!cancelled) showError(error);
    }
  );

  return () => {
    cancelled = true;
    container.removeAttribute('aria-busy');
  };
}
