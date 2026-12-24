/** Framework-free "extras for your stay" section of the booking form. */
import { t } from '../../intl';
import {
  fetchFreeWindows,
  fetchQuote,
  type ApiConfig,
  type Article,
  type ArticleQuote,
  type StayDates,
  type TimeWindow
} from '../../_lib/articles';
import {
  isWholeStay,
  needsTime as isTimed,
  nightlyAmount,
  stayDays,
  stayNights,
  type BookingArticleLine
} from '../../_lib/article_extras';
import {
  durationOptions,
  startOptions,
  wallClock,
  type Slot
} from '../../_lib/article_times';
import { el } from '../../_lib/dom';
import {
  chips,
  dateLabel,
  durationLabel,
  errorMessage,
  field,
  money,
  select
} from './shared';

interface ExtrasOptions {
  config: ApiConfig;
  objectCode: string;
  articles: Article[];
  currency?: string;
  /** `incomplete` lists added articles that cannot be booked as chosen. */
  onChange: (lines: BookingArticleLine[], incomplete: string[]) => void;
}

export interface ExtrasView {
  element: HTMLElement;
  setStay: (arrival: string, departure: string) => void;
  /** Points the guest at articles that stand in the way of booking. */
  refuse: (codes: string[]) => void;
  /** Call before dropping the view: late answers are ignored from then on. */
  dispose: () => void;
}

interface Pick {
  date: string;
  minutes: number;
  time: string | null;
  start: string | null;
  quantity: number;
  windows: TimeWindow[];
  quote: ArticleQuote | null;
  loading: boolean;
  problem: string;
  run: number;
}

/** With this few articles, search controls would only be in the way. */
const SEARCH_FROM = 4;
const SHOWN_FIRST = 3;
const LOW_STOCK = 5;

export function createExtrasView({
  config,
  objectCode,
  articles,
  currency,
  onChange
}: ExtrasOptions): ExtrasView {
  const picks = new Map<string, Pick>();
  /** Free windows per `code|date`, for the day filter. */
  const dayWindows = new Map<string, TimeWindow[]>();
  const searchable = articles.length >= SEARCH_FROM;
  let days: string[] = [];
  let stay: StayDates = { arrival_date: '', departure_date: '' };
  let query = '';
  let type = '';
  let category = '';
  let day = '';
  let time = '';
  let showAll = false;
  let disposed = false;
  /** Elements made inert while the full screen panel is open. */
  let covered: Element[] = [];

  const notice = el('div', { class: 'bu-extras-notice', role: 'alert' });
  const list = el('div', { class: 'bu-extras-list' });
  const typeChips = el('div', { class: 'bu-chips' });
  const categoryChips = el('div', { class: 'bu-chips' });
  const search = el('input', {
    type: 'search',
    placeholder: t('extras_search_placeholder')
  });
  const daySelect = select('', [], '');
  const timeSelect = select(
    '',
    [
      ['', t('any_time')],
      ...Array.from({ length: 15 }, (_, index): [string, string] => {
        const hour = `${String(index + 7).padStart(2, '0')}:00`;
        return [hour, hour];
      })
    ],
    ''
  );
  const count = el('span', { class: 'bu-article-muted', role: 'status' });
  const button = (label: string, className: string, click: () => void) => {
    const node = el('button', { type: 'button', class: className }, label);
    node.addEventListener('click', click);
    return node;
  };
  const clear = button(t('clear_filters'), 'bu-link-button', () => {
    query = type = category = day = time = '';
    search.value = daySelect.value = timeSelect.value = '';
    render();
  });
  const more = button('', 'bu-extra-secondary', () => {
    showAll = true;
    render();
  });

  const browse = button(
    t('search_extras'),
    'bu-extra-secondary bu-extras-browse',
    () => setOpen(true)
  );
  const done = button(t('done'), 'bu-extra-secondary bu-extras-done', () =>
    setOpen(false)
  );

  /** On narrow screens the section opens as a full screen dialog. */
  function setOpen(open: boolean): void {
    if (open === element.classList.contains('bu-open')) return;
    element.classList.toggle('bu-open', open);
    if (open) {
      element.setAttribute('role', 'dialog');
      element.setAttribute('aria-modal', 'true');
      element.setAttribute('aria-label', t('search_extras'));
      // Everything beside the section and its ancestors is out of reach.
      let node: Element = element;
      while (node !== document.body && node.parentElement) {
        covered.push(
          ...Array.from(node.parentElement.children).filter(
            (sibling) => sibling !== node && !sibling.hasAttribute('inert')
          )
        );
        node = node.parentElement;
      }
      covered.forEach((other) => other.setAttribute('inert', ''));
      window.addEventListener('resize', closeWhenWide);
      search.focus();
    } else {
      ['role', 'aria-modal', 'aria-label'].forEach((name) =>
        element.removeAttribute(name)
      );
      covered.forEach((other) => other.removeAttribute('inert'));
      covered = [];
      window.removeEventListener('resize', closeWhenWide);
      browse.focus();
    }
  }

  /** The panel only exists on narrow screens, where "Done" is shown. */
  function closeWhenWide(): void {
    if (getComputedStyle(done).display === 'none') setOpen(false);
  }

  const element = el('div', {
    class: `form-section bup-16 bu-articles bu-extras-section${searchable ? ' bu-searchable' : ''}`
  });
  element.append(
    el('h2', {}, t('extras_title')),
    el('span', { class: 'bu-article-muted' }, t('extras_intro')),
    notice,
    ...(searchable
      ? [
          browse,
          el(
            'div',
            { class: 'bu-extras-controls' },
            field(t('search_extras'), search),
            typeChips,
            categoryChips,
            el(
              'div',
              { class: 'bu-article-fields' },
              field(t('day_of_stay'), daySelect),
              field(t('start_time'), timeSelect)
            ),
            el('div', { class: 'bu-article-total' }, count, clear)
          )
        ]
      : []),
    list,
    more,
    done
  );

  function slotsFor(
    article: Article,
    windows: TimeWindow[],
    minutes: number
  ): Slot[] {
    const departure = days[days.length - 1];
    return startOptions(
      windows,
      article.start_step_minutes,
      minutes,
      article.time_zone
    ).filter((slot) => {
      const end = Date.parse(slot.at) + minutes * 60_000;
      return wallClock(end, article.time_zone).slice(0, 10) <= departure;
    });
  }

  const isBookable = (article: Article, pick: Pick): boolean =>
    !pick.loading &&
    !!pick.quote &&
    pick.quote.available &&
    pick.quote.priced &&
    (!isTimed(article) || !!pick.start);

  function emit(): void {
    if (disposed) return;
    const lines: BookingArticleLine[] = [];
    const incomplete: string[] = [];
    articles.forEach((article) => {
      const pick = picks.get(article.code);
      if (!pick) return;
      if (!isBookable(article, pick)) {
        incomplete.push(article.code);
        return;
      }
      lines.push({
        code: article.code,
        quantity: pick.quantity,
        ...(isTimed(article) && {
          starts_at: pick.start!,
          duration_minutes: pick.minutes
        })
      });
    });
    onChange(lines, incomplete);
  }

  function update(): void {
    emit();
    render();
  }

  async function reload(article: Article, pick: Pick): Promise<void> {
    const mine = ++pick.run;
    const stale = (): boolean =>
      mine !== pick.run || picks.get(article.code) !== pick;
    Object.assign(pick, { loading: true, quote: null, problem: '' });
    update();
    try {
      let window: TimeWindow | undefined;
      if (isTimed(article)) {
        const windows = await fetchFreeWindows(
          config,
          article.code,
          pick.date,
          pick.quantity,
          objectCode
        );
        if (stale()) return;
        pick.windows = windows;
        const slots = slotsFor(article, windows, pick.minutes);
        // A time that was already chosen is never swapped for another one:
        // when it is gone the guest has to pick again.
        const slot = pick.start
          ? slots.find((option) => option.at === pick.start)
          : (slots.find((option) => option.time === pick.time) ?? slots[0]);
        pick.start = slot?.at ?? pick.start;
        pick.time = slot?.time ?? pick.time;
        if (slot) {
          window = {
            starts_at: slot.at,
            ends_at: new Date(
              Date.parse(slot.at) + pick.minutes * 60_000
            ).toISOString()
          };
        } else {
          pick.problem = t(slots.length ? 'time_taken' : 'no_times_available');
        }
      }
      if (!isTimed(article) || window) {
        const quote = await fetchQuote(
          config,
          article.code,
          pick.quantity,
          window,
          currency,
          objectCode,
          isWholeStay(article) ? stay : undefined
        );
        if (stale()) return;
        pick.quote = quote;
        if (!quote.available || !quote.priced) {
          pick.problem = t(
            isWholeStay(article) && quote.priced
              ? 'not_available_all_nights'
              : 'article_unavailable'
          );
        }
      }
    } catch (error) {
      if (stale()) return;
      pick.problem = errorMessage(error);
    }
    pick.loading = false;
    update();
  }

  function add(article: Article): void {
    const durations = durationOptions(article);
    const pick: Pick = {
      date: day || days[0],
      minutes: durations[0],
      time: time || null,
      start: null,
      quantity: 1,
      windows: [],
      quote: null,
      loading: true,
      problem: '',
      run: 0
    };
    picks.set(article.code, pick);
    notice.replaceChildren();
    void reload(article, pick);
  }

  function remove(code: string): void {
    picks.delete(code);
    notice.replaceChildren();
    update();
  }

  /** Whether the article has room on the filtered day; undefined while unknown. */
  function freeOnDay(article: Article): boolean | undefined {
    if (!day || !isTimed(article)) return undefined;
    const key = `${article.code}|${day}`;
    const windows = dayWindows.get(key);
    if (!windows) return undefined;
    const slots = slotsFor(article, windows, durationOptions(article)[0]);
    return time ? slots.some((slot) => slot.time === time) : slots.length > 0;
  }

  function loadDay(): void {
    const chosen = day;
    articles.filter(isTimed).forEach((article) => {
      const key = `${article.code}|${chosen}`;
      if (!chosen || dayWindows.has(key)) return;
      void fetchFreeWindows(config, article.code, chosen, 1, objectCode)
        .then((windows) => {
          dayWindows.set(key, windows);
          render();
        })
        // Unknown availability simply shows no badge.
        .catch(() => undefined);
    });
  }

  function configurator(article: Article, pick: Pick): HTMLElement {
    const service = article.article_type === 'service';
    const durations = durationOptions(article);
    const change = (values: Partial<Pick>): void => {
      Object.assign(pick, values);
      void reload(article, pick);
    };
    const group = (
      label: string,
      name: string,
      nodes: HTMLElement[]
    ): HTMLElement[] => {
      nodes.forEach((node) =>
        node.setAttribute(
          'data-focus',
          `${article.code}|${name}|${node.dataset.value}`
        )
      );
      return [
        el('span', {}, label),
        el('div', { class: `bu-chips bu-extra-${name}` }, ...nodes)
      ];
    };
    const step = (delta: number, label: string, symbol: string) => {
      const node = button(symbol, 'bu-chip', () => {
        const max = article.max_quantity_per_order ?? 10;
        const quantity = Math.min(max, Math.max(1, pick.quantity + delta));
        if (quantity !== pick.quantity) change({ quantity });
      });
      node.setAttribute('aria-label', label);
      node.setAttribute('data-focus', `${article.code}|step|${delta}`);
      return node;
    };
    const slots = slotsFor(article, pick.windows, pick.minutes);
    let ends = '';
    if (slots.some((slot) => slot.at === pick.start)) {
      const end = Date.parse(pick.start!) + pick.minutes * 60_000;
      const [date, at] = wallClock(end, article.time_zone).split(' ');
      ends = t(service ? 'ends_at' : 'return_at', {
        time: `${dateLabel(date)}, ${at}`
      });
    }
    if (isWholeStay(article) && isBookable(article, pick)) {
      const nights = stayNights(stay.arrival_date, stay.departure_date);
      ends =
        article.stay_price_basis === 'per_night'
          ? t('stay_nights_times', {
              count: nights,
              amount: money(
                nightlyAmount(
                  pick.quote!.unit_price,
                  pick.quote!.sub_total!,
                  pick.quantity,
                  nights
                ),
                pick.quote!.currency
              )
            })
          : t('for_whole_stay');
    }
    const deposit = Number(article.deposit_amount) * pick.quantity;

    return el(
      'div',
      { class: 'bu-extra-config' },
      ...(isTimed(article)
        ? [
            ...group(
              t('day_of_stay'),
              'day',
              chips(days, pick.date, dateLabel, (date) =>
                change({ date, start: null })
              )
            ),
            ...(durations.length > 1
              ? group(
                  t('duration'),
                  'duration',
                  chips(durations, pick.minutes, durationLabel, (minutes) =>
                    change({ minutes })
                  )
                )
              : []),
            ...group(
              t('start_time'),
              'time',
              chips(
                slots.map((slot) => slot.at),
                pick.start,
                (at) => slots.find((slot) => slot.at === at)!.time,
                (start) =>
                  change({
                    start,
                    time: slots.find((slot) => slot.at === start)!.time
                  })
              )
            )
          ]
        : []),
      el(
        'div',
        { class: 'bu-article-quantity' },
        el('span', {}, t(service ? 'persons_label' : 'quantity')),
        step(-1, t('one_fewer'), '−'),
        el('strong', {}, String(pick.quantity)),
        step(1, t('one_more'), '+')
      ),
      el(
        'div',
        { class: 'bu-article-total bu-extra-result' },
        el(
          'span',
          { role: 'status' },
          pick.loading ? t('loading') : pick.problem || ends
        ),
        isBookable(article, pick)
          ? el(
              'strong',
              {},
              money(pick.quote!.sub_total!, pick.quote!.currency)
            )
          : null
      ),
      deposit > 0
        ? el(
            'span',
            { class: 'bu-article-muted' },
            t('article_deposit_note', {
              amount: money(deposit, article.currency)
            })
          )
        : null
    );
  }

  function row(article: Article): HTMLElement {
    const pick = picks.get(article.code);
    const free = freeOnDay(article);
    const stock =
      !isTimed(article) &&
      pick?.quote?.remaining != null &&
      pick.quote.remaining > 0 &&
      pick.quote.remaining <= LOW_STOCK
        ? t('only_left', { count: pick.quote.remaining })
        : '';
    const basis = article.stay_price_basis;
    const toggle = pick
      ? button(t('remove'), 'bu-link-button', () => remove(article.code))
      : button(t('add'), 'bu-extra-secondary', () => add(article));
    toggle.setAttribute('data-focus', `${article.code}|toggle`);

    return el(
      'div',
      {
        class: `bu-extra-item${pick ? ' bu-added' : ''}`,
        'data-code': article.code
      },
      el(
        'div',
        { class: 'bu-extra-head' },
        article.image_url
          ? el('img', { src: article.image_url, alt: '', loading: 'lazy' })
          : null,
        el(
          'div',
          {},
          el('span', { class: 'bu-article-muted' }, article.category?.name),
          el('strong', {}, article.name),
          el('span', {}, article.short_description),
          isWholeStay(article) && basis
            ? el('span', { class: 'bu-extra-basis' }, t(basis))
            : null,
          free === undefined
            ? null
            : el(
                'span',
                { class: free ? 'bu-extra-free' : 'bu-extra-full' },
                t(free ? 'free_on_day' : 'full_on_day', {
                  day: dateLabel(day)
                })
              ),
          stock ? el('span', { class: 'bu-extra-full' }, stock) : null
        ),
        free === false && !pick ? null : toggle
      ),
      pick ? configurator(article, pick) : null
    );
  }

  function filterChips(
    node: HTMLElement,
    values: string[],
    selected: string,
    label: (value: string) => string,
    choose: (value: string) => void
  ): void {
    const nodes = chips(values, selected, label, (value) => {
      choose(value);
      render();
    });
    nodes.forEach((chip) =>
      chip.setAttribute('data-focus', `${label('')}|${chip.dataset.value}`)
    );
    node.replaceChildren(...nodes);
  }

  function render(): void {
    const focused = (document.activeElement as HTMLElement | null)?.dataset
      .focus;
    const types = [...new Set(articles.map((a) => a.article_type))];
    filterChips(
      typeChips,
      types.length > 1 ? ['', ...types] : [],
      type,
      (value) => t(value ? `type_${value}` : 'everything'),
      (value) => (type = value)
    );
    const categories = [
      ...new Set(articles.map((a) => a.category?.name ?? ''))
    ].filter(Boolean);
    filterChips(
      categoryChips,
      categories.length > 1 ? ['', ...categories] : [],
      category,
      (value) => value || t('all_categories'),
      (value) => (category = value)
    );

    const needle = query.trim().toLowerCase();
    // Added articles stay visible whatever the filters say.
    const matching = articles.filter(
      (article) =>
        picks.has(article.code) ||
        ((!type || article.article_type === type) &&
          (!category || article.category?.name === category) &&
          `${article.name} ${article.short_description ?? ''}`
            .toLowerCase()
            .includes(needle))
    );
    const rank = (article: Article): number =>
      picks.has(article.code) ? 0 : freeOnDay(article) === false ? 2 : 1;
    matching.sort((a, b) => rank(a) - rank(b));
    const filtered = !!(needle || type || category || day);
    const limit =
      !searchable || showAll || filtered
        ? matching.length
        : Math.max(SHOWN_FIRST, picks.size);

    list.replaceChildren(
      ...(matching.length
        ? matching.slice(0, limit).map(row)
        : [el('p', {}, t('no_articles_found'))])
    );
    more.hidden = limit >= matching.length;
    more.textContent = t('show_all_extras', { count: matching.length });
    count.textContent = t('articles_count', { count: matching.length });
    clear.hidden = !filtered;
    timeSelect.disabled = !day;
    if (focused) {
      element
        .querySelector<HTMLElement>(`[data-focus="${CSS.escape(focused)}"]`)
        ?.focus();
    }
  }

  search.addEventListener('input', () => {
    query = search.value;
    render();
  });
  daySelect.addEventListener('change', () => {
    day = daySelect.value;
    loadDay();
    render();
  });
  timeSelect.addEventListener('change', () => {
    time = timeSelect.value;
    render();
  });
  element.addEventListener('keydown', (event) => {
    // The section sits inside the booking form: Enter must not book.
    if (event.key === 'Enter' && event.target === search) {
      event.preventDefault();
    }
    if (event.key === 'Escape') setOpen(false);
  });

  return {
    element,
    setStay(arrival, departure) {
      days = stayDays(arrival, departure);
      stay = { arrival_date: arrival, departure_date: departure };
      dayWindows.clear();
      if (!days.includes(day)) day = '';
      daySelect.replaceChildren(
        el('option', { value: '' }, t('any_day')),
        ...days.map((value) => el('option', { value }, dateLabel(value)))
      );
      daySelect.value = day;
      loadDay();

      const dropped: string[] = [];
      articles.forEach((article) => {
        const pick = picks.get(article.code);
        if (!pick) return;
        if (isTimed(article) && !days.includes(pick.date)) {
          picks.delete(article.code);
          dropped.push(article.name);
        } else {
          void reload(article, pick);
        }
      });
      notice.replaceChildren(
        ...dropped.map((name) => el('p', {}, t('extra_outside_stay', { name })))
      );
      update();
    },
    refuse(codes) {
      const refused = articles.filter((a) => codes.includes(a.code));
      notice.replaceChildren(
        el('strong', {}, t('booking_not_made')),
        ...refused.map((article) =>
          el(
            'p',
            {},
            t('extra_refused', { name: article.name }),
            ' ',
            button(t('remove'), 'bu-link-button', () => remove(article.code))
          )
        )
      );
      // Availability changed: fetch what is still free.
      refused.forEach((article) => {
        const pick = picks.get(article.code);
        if (pick) void reload(article, pick);
      });
      element.scrollIntoView?.({ block: 'center' });
    },
    dispose() {
      setOpen(false);
      disposed = true;
    }
  };
}
