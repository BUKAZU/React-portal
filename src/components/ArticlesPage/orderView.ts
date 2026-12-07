import { t } from '../../intl';
import {
  createOrder,
  fetchFreeWindows,
  fetchQuote,
  startPayment,
  type Article,
  type ArticleQuote,
  type OrderPayload,
  type TimeWindow
} from '../../_lib/articles';
import {
  addDays,
  buildWindow,
  durationOptions,
  startOptions,
  wallClock,
  withOrderToken
} from '../../_lib/article_times';
import { loadCountries } from '../../_lib/countries';
import { el } from '../../_lib/dom';
import { redirectTo } from '../../_lib/navigation';
import { createGallery } from './gallery';
import {
  dateLabel,
  durationLabel,
  errorMessage,
  field,
  money,
  type Choice,
  type ViewContext
} from './shared';

interface OrderViewOptions extends ViewContext {
  article: Article;
  choice: Choice;
  onBack: () => void;
  /** The order exists but there is nothing (left) to redirect to. */
  onPlaced: (token: string) => void;
}

const DAYS_SHOWN = 14;

function newKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function chips<T extends string | number>(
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

export function createOrderView({
  config,
  isActive,
  article,
  choice,
  onBack,
  onPlaced
}: OrderViewOptions): HTMLElement {
  const timed = article.article_type !== 'sellable';
  const durations = durationOptions(article);
  const advance = article.max_advance_days;
  const maxQuantity = article.max_quantity_per_order ?? 10;
  const days = Array.from(
    { length: Math.min(DAYS_SHOWN, (advance ?? DAYS_SHOWN) + 1) },
    (_, index) => addDays(new Date(), index)
  );

  const lastDay = advance === null ? undefined : addDays(new Date(), advance);
  /** `yyyy-MM-dd` strings compare in date order. */
  const isBookable = (value: string): boolean =>
    value >= days[0] && (!lastDay || value <= lastDay);
  let date = isBookable(choice.date) ? choice.date : days[0];
  let minutes = durations.includes(choice.minutes)
    ? choice.minutes
    : durations[0];
  let time: string | null = choice.time;
  /** The chosen start instant; `time` alone is ambiguous in a repeated hour. */
  let start: string | null = null;
  let quantity = Math.min(choice.quantity, maxQuantity);
  let windows: TimeWindow[] = [];
  let quote: ArticleQuote | null = null;
  let submitting = false;
  let run = 0;
  let key = newKey();

  const dateInput = el('input', {
    type: 'date',
    min: days[0],
    max: lastDay,
    'aria-label': t('date')
  });
  const dayChips = el('div', { class: 'bu-chips' });
  const durationChips = el('div', { class: 'bu-chips' });
  const timeChips = el('div', { class: 'bu-chips' });
  const quantityValue = el('strong', {});
  const when = el('span', { class: 'bu-article-muted' });
  const price = el('strong', {});
  const returns = el('strong', {});
  const deposit = el('span', {});
  const message = el('p', { class: 'bu-article-message', role: 'status' });
  const submit = el(
    'button',
    { type: 'submit', class: 'bu-article-order', disabled: true },
    t('order_and_pay')
  );

  const barWhen = el('span', { class: 'bu-article-muted' });
  const barPrice = el('strong', {});
  const barSubmit = el(
    'button',
    { type: 'submit', class: 'bu-article-order', disabled: true },
    t('order_and_pay')
  );

  function selectedWindow(): TimeWindow | undefined {
    if (!start) return undefined;
    return {
      starts_at: start,
      ends_at: new Date(Date.parse(start) + minutes * 60_000).toISOString()
    };
  }

  function render(): void {
    dateInput.value = date;
    dayChips.replaceChildren(
      ...chips(days, date, dateLabel, (value) => {
        date = value;
        start = null;
        void reload();
      })
    );
    durationChips.replaceChildren(
      ...chips(durations, minutes, durationLabel, (value) => {
        minutes = value;
        void reload();
      })
    );
    const slots = startOptions(
      windows,
      article.start_step_minutes,
      minutes,
      article.time_zone
    );
    timeChips.replaceChildren(
      ...(slots.length
        ? chips(
            slots.map((slot) => slot.at),
            start,
            (at) => slots.find((slot) => slot.at === at)!.time,
            (at) => {
              start = at;
              time = slots.find((slot) => slot.at === at)!.time;
              void reload();
            }
          )
        : [el('span', {}, t('no_times_available'))])
    );
    quantityValue.textContent = String(quantity);
    when.textContent = [
      `${quantity} × ${article.name}`,
      timed && start
        ? `${dateLabel(date)}, ${time}, ${durationLabel(minutes)}`
        : ''
    ]
      .filter(Boolean)
      .join(' · ');
    const priced = quote?.priced && quote.sub_total !== null;
    price.textContent = priced
      ? money(quote!.sub_total!, quote!.currency)
      : '–';
    const period = selectedWindow();
    returns.textContent = '';
    if (period) {
      const [day, at] = wallClock(period.ends_at, article.time_zone).split(' ');
      returns.textContent = t('return_at', {
        time: `${dateLabel(day)}, ${at}`
      });
    }
    barWhen.textContent = [when.textContent, returns.textContent]
      .filter(Boolean)
      .join(' · ');
    barPrice.textContent = price.textContent;
    const amount = Number(article.deposit_amount) * quantity;
    deposit.textContent =
      amount > 0
        ? t('article_deposit_note', {
            amount: money(amount, article.currency)
          })
        : '';
    // Nothing may change while an order is being placed.
    Array.from(form.elements).forEach((control) =>
      control.toggleAttribute('disabled', submitting)
    );
    submit.disabled = submitting || !(priced && quote!.available);
    barSubmit.disabled = submit.disabled;
  }

  /** Refreshes the free start times and the quote for the current choices. */
  async function reload(): Promise<void> {
    const mine = ++run;
    // Different choices make a different order, which needs its own key.
    key = newKey();
    quote = null;
    message.textContent = '';
    render();
    try {
      if (timed) {
        const free = await fetchFreeWindows(
          config,
          article.code,
          date,
          quantity
        );
        if (mine !== run || !isActive()) return;
        windows = free;
        const slots = startOptions(
          windows,
          article.start_step_minutes,
          minutes,
          article.time_zone
        );
        const slot =
          slots.find((option) => option.at === start) ??
          slots.find((option) => option.time === time) ??
          slots[0];
        start = slot?.at ?? null;
        time = slot?.time ?? time;
        render();
        if (!start) return;
      }
      const answer = await fetchQuote(
        config,
        article.code,
        quantity,
        selectedWindow(),
        choice.currency
      );
      if (mine !== run || !isActive()) return;
      quote = answer;
      if (!answer.available) message.textContent = t('article_unavailable');
      render();
    } catch (error) {
      if (mine !== run || !isActive()) return;
      message.textContent = errorMessage(error);
    }
  }

  // The chips only cover the coming days; this reaches any later date.
  dateInput.addEventListener('change', () => {
    if (!isBookable(dateInput.value)) return;
    date = dateInput.value;
    start = null;
    void reload();
  });

  const step = (change: number, label: string, symbol: string) => {
    const button = el(
      'button',
      { type: 'button', class: 'bu-chip', 'aria-label': label },
      symbol
    );
    button.addEventListener('click', () => {
      const next = Math.min(maxQuantity, Math.max(1, quantity + change));
      if (next === quantity) return;
      quantity = next;
      void reload();
    });
    return button;
  };

  const input = (name: string, type = 'text', required = false) =>
    el('input', { name, type, required });
  const country = el(
    'select',
    { name: 'country' },
    el('option', { value: '' })
  );
  void loadCountries(config.locale)
    .then((countries) => {
      country.append(
        ...countries.map((entry) =>
          el('option', { value: entry.alpha2 }, entry.name)
        )
      );
    })
    // Country is optional: without the list the field simply stays empty.
    .catch(() => undefined);

  const form = el(
    'form',
    { class: 'bu-article-form' },
    el(
      'div',
      { class: 'bu-article-main' },
      el(
        'section',
        {},
        el('h3', {}, t('when_and_how_many')),
        ...(timed
          ? [
              el('span', {}, t('date')),
              dateInput,
              dayChips,
              el('span', {}, t('duration')),
              durationChips,
              el('span', {}, t('start_time')),
              timeChips
            ]
          : []),
        el(
          'div',
          { class: 'bu-article-quantity' },
          el('span', {}, t('quantity')),
          step(-1, t('one_fewer'), '−'),
          quantityValue,
          step(1, t('one_more'), '+')
        )
      ),
      el(
        'section',
        {},
        el('h3', {}, t('your_details')),
        el(
          'div',
          { class: 'bu-article-fields' },
          field(t('first_name'), input('first_name')),
          field(t('last_name'), input('last_name')),
          field(`${t('email')} *`, input('email', 'email', true)),
          field(t('phone_number'), input('phone', 'tel')),
          field(t('country'), country),
          field(t('comments'), el('textarea', { name: 'notes', rows: '3' }))
        )
      ),
      article.terms
        ? el(
            'section',
            {},
            el('h3', {}, t('rental_terms')),
            el('p', { class: 'bu-article-text' }, article.terms)
          )
        : null
    ),
    el(
      'aside',
      { class: 'bu-article-summary' },
      el('h3', {}, t('your_order')),
      when,
      returns,
      el(
        'div',
        { class: 'bu-article-total' },
        el('span', {}, t('total_incl_vat')),
        price
      ),
      deposit,
      article.terms
        ? el(
            'label',
            { class: 'bu-article-check' },
            el('input', { type: 'checkbox', required: true }),
            el('span', {}, t('accept_rental_terms'))
          )
        : null,
      message,
      submit
    ),
    el(
      'div',
      { class: 'bu-article-bar' },
      el('div', {}, barWhen, barPrice),
      barSubmit
    )
  );

  function payload(): OrderPayload {
    const data = new FormData(form);
    const value = (name: string): string => String(data.get(name)).trim();
    return {
      email: value('email'),
      first_name: value('first_name'),
      last_name: value('last_name'),
      phone: value('phone'),
      country: value('country'),
      notes: value('notes'),
      currency: choice.currency,
      language: config.locale,
      idempotency_key: key,
      lines: [{ code: article.code, quantity, ...selectedWindow() }]
    };
  }

  async function placeOrder(): Promise<void> {
    // Read before the fields are disabled: FormData skips disabled controls.
    const request = payload();
    submitting = true;
    message.textContent = t('loading');
    render();
    /** Set once the order exists. */
    let token: string | undefined;
    try {
      const order = await createOrder(config, request);
      // The guest left: do not pull them back to this order.
      if (!isActive()) return;
      token = order.access_token!;
      if (Number(order.balance_due) <= 0) {
        onPlaced(token);
        return;
      }
      const checkout = await startPayment(
        config,
        token,
        withOrderToken(window.location.href, token)
      );
      if (isActive()) redirectTo(checkout);
    } catch (error) {
      if (!isActive()) return;
      // The order exists; the status view offers to pay it again.
      if (token) {
        onPlaced(token);
        return;
      }
      submitting = false;
      render();
      message.textContent = errorMessage(error);
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!submit.disabled) void placeOrder();
  });
  // A changed payload is a new order attempt, so it gets a new key.
  form.addEventListener('change', () => {
    key = newKey();
  });

  const back = el(
    'button',
    { type: 'button', class: 'bu-link-button' },
    `‹ ${t('back_to_articles')}`
  );
  back.addEventListener('click', onBack);

  void reload();

  return el(
    'div',
    { class: 'bu-article-detail' },
    back,
    el(
      'header',
      {},
      createGallery(article),
      el(
        'div',
        {},
        el('span', { class: 'bu-article-muted' }, article.category?.name),
        el('h2', {}, article.name),
        el(
          'p',
          { class: 'bu-article-text' },
          article.description ?? article.short_description
        )
      )
    ),
    form
  );
}
