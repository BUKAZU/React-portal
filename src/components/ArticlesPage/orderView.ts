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
import {
  isWithin,
  overlappingQuantity,
  quantityToCheck
} from '../../_lib/article_overlap';
import { el } from '../../_lib/dom';
import { redirectTo } from '../../_lib/navigation';
import { createGallery } from './gallery';
import {
  sumAmounts,
  toOrderLines,
  type CartLine
} from '../../_lib/article_cart';
import {
  chips,
  dateLabel,
  depositNote,
  dueLabel,
  durationLabel,
  errorMessage,
  field,
  money,
  type Choice,
  type ViewContext
} from './shared';

interface OrderViewOptions extends ViewContext {
  /** Absent when checking out what is already in the order. */
  article?: Article;
  choice: Choice;
  /** Articles added earlier; `onRemove` takes one out of this same array. */
  cart: CartLine[];
  onRemove: (id: string) => void;
  onAdd: (line: CartLine) => void;
  onBack: () => void;
  /** The order exists but there is nothing (left) to redirect to. */
  onPlaced: (token: string) => void;
}

const DAYS_SHOWN = 14;

function newKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function createOrderView({
  config,
  isActive,
  article,
  choice,
  cart,
  onRemove,
  onAdd,
  onBack,
  onPlaced
}: OrderViewOptions): HTMLElement {
  const timed = !!article && article.article_type !== 'sellable';
  const service = article?.article_type === 'service';
  const quantityLabel = t(service ? 'persons_label' : 'quantity');
  const termsTitle = t(service ? 'terms_title' : 'rental_terms');
  const durations = article ? durationOptions(article) : [];
  const advance = article?.max_advance_days ?? null;
  const maxQuantity = article?.max_quantity_per_order ?? 10;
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
  /** Free windows for the quantity including what the order already takes. */
  let sharedWindows = new Map<number, TimeWindow[]>();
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
  const totals = el('div', { class: 'bu-article-totals' });
  const returns = el('strong', {});
  const deposit = el('div', { class: 'bu-article-totals' });
  const message = el('p', { class: 'bu-article-message', role: 'status' });
  const submit = el(
    'button',
    { type: 'submit', class: 'bu-article-order', disabled: true },
    t('order_and_pay')
  );

  const added = el('div', { class: 'bu-article-lines' });
  const addMore = el(
    'button',
    { type: 'button', class: 'bu-extra-secondary', disabled: true },
    t('add_and_choose_more')
  );
  const barWhen = el('span', { class: 'bu-article-muted' });
  const barPrice = el('strong', {});
  const barSubmit = el(
    'button',
    { type: 'submit', class: 'bu-article-order', disabled: true },
    t('order_and_pay')
  );

  function selectedWindow(): TimeWindow | undefined {
    return start ? windowAt(start) : undefined;
  }

  const windowAt = (at: string): TimeWindow => ({
    starts_at: at,
    ends_at: new Date(Date.parse(at) + minutes * 60_000).toISOString()
  });

  /** Units of this rental the order already takes when starting at `at`. */
  function ownAt(at: string): number {
    const others = cart
      .filter((line) => line.code === article!.code && line.window)
      .map((line) => ({ ...line.window!, quantity: line.quantity }));
    return overlappingQuantity(windowAt(at), others, article);
  }

  const sharedQuantity = (at: string): number =>
    quantityToCheck(quantity, ownAt(at), article!.max_quantity_per_order);

  /** Whether a start time fits next to what is already in the order. */
  function fits(at: string): boolean {
    const free = sharedWindows.get(sharedQuantity(at));
    // Unknown: offered, and the quote has the last word.
    return !free || isWithin(windowAt(at), free);
  }

  /** The order's own units in the way of the chosen time, if it is too many. */
  function clash(): number {
    const remaining = quote?.remaining;
    if (!timed || !start || remaining == null) return 0;
    const own = ownAt(start);
    return quantity + own > remaining ? own : 0;
  }

  /** Says why the chosen article cannot be ordered, or nothing if it can. */
  function showProblem({ available, priced, sub_total }: ArticleQuote): void {
    const own = clash();
    let problem = '';
    if (!available || !priced || sub_total === null) {
      problem = t('article_unavailable');
    } else if (own) {
      problem = t('extra_already_booked', { count: own });
    }
    message.textContent = problem;
  }

  /** The article being configured, once it can be ordered as chosen. */
  function currentLine(): CartLine | null {
    const period = selectedWindow();
    if (!article || (timed && !period)) return null;
    if (
      !quote?.available ||
      !quote.priced ||
      quote.sub_total === null ||
      clash()
    ) {
      return null;
    }
    return {
      id: newKey(),
      code: article.code,
      quantity,
      window: period,
      title: `${quantity} × ${article.name}`,
      period: period
        ? `${dateLabel(date)}, ${time}, ${durationLabel(minutes)}`
        : '',
      amount: Number(quote.sub_total),
      currency: quote.currency,
      deposit: Number(quote.deposit_total),
      dueOnline: Number(quote.due_online),
      dueOnSite: Number(quote.due_on_site),
      terms: article.terms
    };
  }

  function renderPicker(current: Article): void {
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
      current.start_step_minutes,
      minutes,
      current.time_zone
    );
    const open = slots.filter((slot) => slot.at === start || fits(slot.at));
    timeChips.replaceChildren(
      ...(open.length
        ? chips(
            open.map((slot) => slot.at),
            start,
            (at) => slots.find((slot) => slot.at === at)!.time,
            (at) => {
              start = at;
              time = slots.find((slot) => slot.at === at)!.time;
              void reload();
            }
          )
        : [el('span', {}, t('no_times_available'))]),
      ...(open.length < slots.length
        ? [el('span', { class: 'bu-article-muted' }, t('extra_times_hidden'))]
        : [])
    );
    quantityValue.textContent = String(quantity);
    when.textContent = [
      `${quantity} × ${current.name}`,
      timed && start
        ? `${dateLabel(date)}, ${time}, ${durationLabel(minutes)}`
        : ''
    ]
      .filter(Boolean)
      .join(' · ');
    const period = selectedWindow();
    returns.textContent = '';
    if (period) {
      const [day, at] = wallClock(period.ends_at, current.time_zone).split(' ');
      returns.textContent = t(service ? 'ends_at' : 'return_at', {
        time: `${dateLabel(day)}, ${at}`
      });
    }
  }

  function renderAdded(): void {
    added.replaceChildren(
      ...cart.map((line) => {
        const remove = el(
          'button',
          { type: 'button', class: 'bu-link-button' },
          t('remove')
        );
        remove.addEventListener('click', () => {
          onRemove(line.id);
          key = newKey();
          // Without a start time there was no room: look again.
          if (timed && !start) {
            void reload();
            return;
          }
          if (quote) showProblem(quote);
          // At the checkout it can only be about the order as it was.
          else if (!article) message.textContent = '';
          render();
        });
        return el(
          'div',
          { class: 'bu-article-total' },
          el(
            'span',
            {},
            line.title,
            line.period ? el('br') : null,
            line.period,
            line.dueOnSite > 0 ? el('br') : null,
            line.dueOnSite > 0 ? t('to_pay_on_site') : null
          ),
          el('span', {}, money(line.amount, line.currency), el('br'), remove)
        );
      })
    );
  }

  /** Price, deposit and what is paid where; a dash while there is no order. */
  function renderTotals(lines: CartLine[]): void {
    const format = (amount: number): string => money(amount, lines[0].currency);
    const row = (label: string, value: string, strong = false): HTMLElement =>
      el(
        'div',
        { class: 'bu-article-total' },
        el('span', {}, t(label)),
        el(strong ? 'strong' : 'span', {}, value)
      );
    const held = sumAmounts(lines, 'deposit');
    const onSite = sumAmounts(lines, 'dueOnSite');
    const dueNow = lines.length ? format(sumAmounts(lines, 'dueOnline')) : '–';
    totals.replaceChildren(
      ...(held > 0 || onSite > 0
        ? [
            row('price_incl_vat', format(sumAmounts(lines))),
            ...(held > 0 ? [row('deposit', format(held))] : []),
            ...(onSite > 0 ? [row('to_pay_on_site', format(onSite))] : []),
            row('pay_now', dueNow, true)
          ]
        : [row('total_incl_vat', dueNow, true)])
    );
    barPrice.textContent = lines.length ? dueLabel(lines) : dueNow;
    // With nothing to pay online the order is confirmed without a checkout.
    const free = lines.length > 0 && sumAmounts(lines, 'dueOnline') === 0;
    submit.textContent = barSubmit.textContent = t(
      free ? 'order' : 'order_and_pay'
    );
    // A deposit is paid where the rest of its line is.
    const notes: HTMLElement[] = [];
    for (const atLocation of [false, true]) {
      const amount = sumAmounts(
        lines.filter((line) => line.dueOnSite > 0 === atLocation),
        'deposit'
      );
      if (amount > 0) {
        const note = depositNote(amount, lines[0].currency, atLocation);
        notes.push(el('span', {}, note));
      }
    }
    deposit.replaceChildren(...notes);
  }

  function render(): void {
    if (article) renderPicker(article);
    renderAdded();
    const line = currentLine();
    const lines = line ? [...cart, line] : cart;
    const ready = article ? !!line : cart.length > 0;
    renderTotals(ready ? lines : []);
    barWhen.textContent = cart.length
      ? t('articles_count', { count: lines.length })
      : [when.textContent, returns.textContent].filter(Boolean).join(' · ');
    // Nothing may change while an order is being placed.
    Array.from(form.elements).forEach((control) =>
      control.toggleAttribute('disabled', submitting)
    );
    submit.disabled = submitting || !ready;
    barSubmit.disabled = submit.disabled;
    addMore.disabled = submitting || !line;
  }

  /** Refreshes the free start times and the quote for the current choices. */
  async function reload(): Promise<void> {
    if (!article) {
      render();
      return;
    }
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
        // Its own map, so a late answer cannot end up between those of another day.
        const shared = new Map<number, TimeWindow[]>();
        sharedWindows = shared;
        const totals = new Set(
          slots.map((option) => sharedQuantity(option.at))
        );
        totals.delete(0);
        await Promise.all(
          Array.from(totals, (total) =>
            fetchFreeWindows(config, article.code, date, total).then(
              (answer) => {
                shared.set(total, answer);
              },
              // Unknown availability: the quote has the last word.
              () => undefined
            )
          )
        );
        if (mine !== run || !isActive()) return;
        const open = slots.filter((option) => fits(option.at));
        const slot =
          slots.find((option) => option.at === start) ??
          open.find((option) => option.time === time) ??
          open.find((option) => !ownAt(option.at)) ??
          open[0];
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
      showProblem(answer);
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
      let max = maxQuantity;
      const own = timed && start ? ownAt(start) : 0;
      if (change > 0 && own && quote?.remaining != null) {
        max = Math.max(quantity, Math.min(max, quote.remaining - own));
      }
      const next = Math.min(max, Math.max(1, quantity + change));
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

  const terms = [
    ...new Set(
      [...cart.map((line) => line.terms), article?.terms].filter(
        (text): text is string => !!text
      )
    )
  ];

  const form = el(
    'form',
    { class: 'bu-article-form' },
    el(
      'div',
      { class: 'bu-article-main' },
      article
        ? el(
            'section',
            {},
            el('h3', {}, t('when_and_how_many')),
            ...(timed
              ? [
                  el('span', {}, t('date')),
                  dateInput,
                  dayChips,
                  // One fixed length leaves nothing to choose.
                  ...(service && durations.length === 1
                    ? []
                    : [el('span', {}, t('duration')), durationChips]),
                  el('span', {}, t('start_time')),
                  timeChips
                ]
              : []),
            el(
              'div',
              { class: 'bu-article-quantity' },
              el('span', {}, quantityLabel),
              step(-1, t('one_fewer'), '−'),
              quantityValue,
              step(1, t('one_more'), '+')
            )
          )
        : null,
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
      ...terms.map((text) =>
        el(
          'section',
          {},
          el('h3', {}, termsTitle),
          el('p', { class: 'bu-article-text' }, text)
        )
      )
    ),
    el(
      'aside',
      { class: 'bu-article-summary' },
      el('h3', {}, t('your_order')),
      added,
      when,
      returns,
      totals,
      deposit,
      terms.length
        ? el(
            'label',
            { class: 'bu-article-check' },
            el('input', { type: 'checkbox', required: true }),
            el('span', {}, t(service ? 'accept_terms' : 'accept_rental_terms'))
          )
        : null,
      message,
      submit,
      article ? addMore : null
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
      lines: toOrderLines(article ? [...cart, currentLine()!] : cart)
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

  addMore.addEventListener('click', () => onAdd(currentLine()!));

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
    article
      ? el(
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
        )
      : el('h2', {}, t('your_order')),
    form
  );
}
