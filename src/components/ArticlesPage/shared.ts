import { wallClock } from '../../_lib/article_times';
import { formatNumber, t } from '../../intl';
import { FormatIntl, Parse_EN_US } from '../../_lib/date_helper';
import { ArticleApiError, type ApiConfig } from '../../_lib/articles';
import { sumAmounts, type CartLine } from '../../_lib/article_cart';
import { el } from '../../_lib/dom';

/** The visitor's search choices, carried over to the order view. */
export interface Choice {
  date: string;
  time: string;
  minutes: number;
  quantity: number;
  /** Undefined on a single-currency portal. */
  currency?: string;
  /** Result filters, kept so that returning to the search restores them. */
  category?: string;
  onlyAvailable?: boolean;
}

export interface ViewContext {
  config: ApiConfig;
  /** False once the view has been replaced; late responses must be dropped. */
  isActive: () => boolean;
}

export function money(value: number | string, currency: string): string {
  return formatNumber(Number(value), { style: 'currency', currency });
}

/** What an order costs now, naming the on-site part when there is one. */
export function dueLabel(lines: CartLine[]): string {
  const { currency } = lines[0];
  const now = money(sumAmounts(lines, 'dueOnline'), currency);
  const onSite = sumAmounts(lines, 'dueOnSite');
  return onSite > 0
    ? `${t('pay_now')} ${now} · ${t('to_pay_on_site')} ${money(onSite, currency)}`
    : now;
}

/** What happens with a deposit: paid with the order or at the location. */
export function depositNote(
  amount: number,
  currency: string,
  onSite: boolean
): string {
  return t(onSite ? 'article_deposit_on_site' : 'article_deposit_note', {
    amount: money(amount, currency)
  });
}

export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [
    hours ? t('duration_hours', { count: hours }) : '',
    rest ? t('duration_minutes', { count: rest }) : ''
  ]
    .join(' ')
    .trim();
}

export function dateLabel(date: string): string {
  return FormatIntl(Parse_EN_US(date), {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
}

export function errorMessage(error: unknown): string {
  return error instanceof ArticleApiError
    ? error.message
    : t('something_went_wrong_please_try_again');
}

export function errorBox(error: unknown): HTMLElement {
  return el(
    'p',
    { class: 'bukazu-error-message', role: 'alert' },
    errorMessage(error)
  );
}

export function chips<T extends string | number>(
  values: T[],
  selected: T | null,
  label: (value: T) => string,
  pick: (value: T) => void
): HTMLElement[] {
  return values.map((value) => {
    const chip = el(
      'button',
      {
        type: 'button',
        class: 'bu-chip',
        'aria-pressed': String(value === selected),
        'data-value': String(value)
      },
      label(value)
    );
    chip.addEventListener('click', () => pick(value));
    return chip;
  });
}

/** `Sun 27 Dec, 09:00 – 11:00 · 2 h`, in the article's own time zone. */
export function periodLabel(
  startsAt: string,
  endsAt: string,
  timeZone: string
): string {
  const [startDay, startTime] = wallClock(startsAt, timeZone).split(' ');
  const [endDay, endTime] = wallClock(endsAt, timeZone).split(' ');
  const end =
    endDay === startDay ? endTime : `${dateLabel(endDay)}, ${endTime}`;
  const minutes = (Date.parse(endsAt) - Date.parse(startsAt)) / 60_000;
  return `${dateLabel(startDay)}, ${startTime} – ${end} · ${durationLabel(minutes)}`;
}

export function field(label: string, control: HTMLElement): HTMLElement {
  return el('label', { class: 'bu-field' }, el('span', {}, label), control);
}

export function select(
  name: string,
  options: [value: string, label: string][],
  selected: string
): HTMLSelectElement {
  const node = el('select', { name });
  node.append(
    ...options.map(([value, label]) => el('option', { value }, label))
  );
  node.value = selected;
  return node;
}
