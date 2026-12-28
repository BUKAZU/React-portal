import { t } from '../../intl';
import {
  fetchArticles,
  fetchOrder,
  startPayment,
  type Order
} from '../../_lib/articles';
import { wallClock, withOrderToken } from '../../_lib/article_times';
import { el } from '../../_lib/dom';
import { redirectTo } from '../../_lib/navigation';
import {
  dateLabel,
  errorBox,
  errorMessage,
  money,
  type ViewContext
} from './shared';

interface StatusViewOptions extends ViewContext {
  token: string;
  onDone: () => void;
}

/** The payment webhook can lag behind the guest's return. */
export const POLL_INTERVAL = 3000;
export const POLL_LIMIT = 10;

type State = 'confirmed' | 'pending' | 'unfulfillable' | 'cancelled';

export function orderState(status: string): State {
  if (status === 'pending_payment' || status === 'draft') return 'pending';
  if (status === 'unfulfillable') return 'unfulfillable';
  if (status === 'cancelled' || status === 'expired') return 'cancelled';
  return 'confirmed';
}

/** Time zone per article code. */
type Zones = Map<string, string>;

function period(line: Order['lines'][number], zones: Zones): string {
  if (!line.starts_at || !line.ends_at) return '';
  const zone = zones.get(String(line.article));
  const clock = (value: string): string =>
    zone ? wallClock(value, zone) : value.replace('T', ' ');
  const start = clock(line.starts_at);
  return `${dateLabel(start.slice(0, 10))}, ${start.slice(11, 16)} – ${clock(line.ends_at).slice(11, 16)}`;
}

function lineRow(
  order: Order,
  line: Order['lines'][number],
  zones: Zones
): HTMLElement {
  const when = period(line, zones);
  return el(
    'div',
    { class: 'bu-article-total' },
    el(
      'span',
      {},
      `${line.quantity} × ${line.name}`,
      when ? el('br') : null,
      when,
      line.on_site ? el('br') : null,
      line.on_site
        ? el('span', { class: 'bu-article-muted' }, t('to_pay_on_site'))
        : null
    ),
    el('span', {}, money(line.sub_total, order.currency))
  );
}

/** What is paid online and on site, each with the deposit that is part of it. */
function totalRows(order: Order): HTMLElement[] {
  const row = (
    label: string,
    amount: number | string,
    tag: 'span' | 'strong'
  ) =>
    el(
      'div',
      { class: 'bu-article-total' },
      el(tag, {}, t(label)),
      el(tag, {}, money(amount, order.currency))
    );
  const depositRow = (onSite: boolean): HTMLElement[] => {
    const held = order.lines
      .filter((line) => line.line_type === 'deposit' && line.on_site === onSite)
      .reduce((sum, line) => sum + Number(line.sub_total), 0);
    return held > 0 ? [row('of_which_deposit', held, 'span')] : [];
  };
  const onSite = Number(order.on_site_total) > 0;
  const split = onSite || Number(order.deposit_total) > 0;
  return [
    row(split ? 'total_online' : 'total_incl_vat', order.total, 'strong'),
    ...depositRow(false),
    ...(onSite ? [row('to_pay_on_site', order.on_site_total, 'strong')] : []),
    ...depositRow(true)
  ];
}

export function createStatusView({
  config,
  isActive,
  token,
  onDone
}: StatusViewOptions): HTMLElement {
  const container = el(
    'div',
    { class: 'bu-article-status', 'aria-live': 'polite' },
    el('p', {}, t('loading'))
  );
  let polls = 0;
  const zones: Promise<Zones> = fetchArticles(config)
    .then(
      (articles) =>
        new Map(articles.map((article) => [article.code, article.time_zone]))
    )
    // Without zones the times are shown as the API sent them.
    .catch(() => new Map<string, string>());

  const done = (label: string): HTMLElement => {
    const button = el(
      'button',
      { type: 'button', class: 'bu-link-button' },
      label
    );
    button.addEventListener('click', onDone);
    return button;
  };

  function render(order: Order, known: Zones): void {
    const state = orderState(order.status);
    const message = el('p', {}, t(`order_${state}_text`));
    const pay = el(
      'button',
      { type: 'button', class: 'bu-article-order' },
      t('pay_now')
    );
    pay.addEventListener('click', () => {
      pay.disabled = true;
      startPayment(config, token, withOrderToken(window.location.href, token))
        .then((checkout) => {
          if (isActive()) redirectTo(checkout);
        })
        .catch((error: unknown) => {
          if (!isActive()) return;
          pay.disabled = false;
          message.textContent = errorMessage(error);
        });
    });

    container.replaceChildren(
      el('h2', {}, t(`order_${state}_title`)),
      message,
      el(
        'section',
        {},
        el('strong', {}, t('order_number', { number: order.order_nr })),
        ...order.lines.map((line) => lineRow(order, line, known)),
        ...totalRows(order)
      ),
      ...(state === 'pending' && Number(order.balance_due) > 0 ? [pay] : []),
      done(t('order_something_else'))
    );
  }

  async function load(): Promise<void> {
    try {
      const order = await fetchOrder(config, token);
      const known = await zones;
      if (!isActive()) return;
      // Re-rendering an unchanged pending order would reset the pay button.
      if (polls === 0 || orderState(order.status) !== 'pending')
        render(order, known);
      if (orderState(order.status) === 'pending' && polls < POLL_LIMIT) {
        polls += 1;
        setTimeout(() => {
          if (isActive()) void load();
        }, POLL_INTERVAL);
      }
    } catch (error) {
      if (!isActive()) return;
      container.replaceChildren(
        errorBox(error),
        done(t('order_something_else'))
      );
    }
  }

  void load();
  return container;
}
