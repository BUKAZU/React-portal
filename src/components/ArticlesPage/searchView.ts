import { t } from '../../intl';
import {
  fetchArticles,
  fetchQuote,
  type Article,
  type ArticleQuote
} from '../../_lib/articles';
import {
  addDays,
  buildWindow,
  durationOptions
} from '../../_lib/article_times';
import { isWholeStay } from '../../_lib/article_extras';
import { el } from '../../_lib/dom';
import type { CartLine } from '../../_lib/article_cart';
import {
  dateLabel,
  dueLabel,
  durationLabel,
  errorBox,
  field,
  money,
  select,
  type Choice,
  type ViewContext
} from './shared';

interface SearchViewOptions extends ViewContext {
  choice: Choice;
  /** Selectable currencies; empty on a single-currency portal. */
  currencies: string[];
  onChoice: (choice: Choice) => void;
  onOrder: (article: Article) => void;
  /** What the guest already added to the order. */
  cart: CartLine[];
  onCheckout: () => void;
}

interface Result {
  article: Article;
  /** Null for stay-only articles and when the quote request failed. */
  quote: ArticleQuote | null;
}

const HOURS = Array.from(
  { length: 17 },
  (_, index) => `${String(index + 6).padStart(2, '0')}:00`
);
const DURATIONS = [60, 120, 240, 480];
const QUANTITIES = Array.from({ length: 10 }, (_, index) => index + 1);

export const isStandalone = (article: Article): boolean =>
  article.standalone_bookable && !article.requires_house_booking;

const isOrderable = ({ quote }: Result): boolean =>
  !!quote && quote.available && quote.priced;

function card(
  result: Result,
  minutes: number,
  onOrder: (article: Article) => void
): HTMLElement {
  const { article, quote } = result;
  const orderable = isOrderable(result);
  // The search cannot ask for this article's durations; the order page can.
  const otherDuration =
    !orderable &&
    isStandalone(article) &&
    article.article_type !== 'sellable' &&
    !durationOptions(article).includes(minutes);
  const openable = orderable || otherDuration;
  // Only a rental is handed back, so only a rental is charged a deposit.
  const deposit =
    article.article_type === 'rentable' ? Number(article.deposit_amount) : 0;
  let badge = t('article_unavailable');
  if (!isStandalone(article)) badge = t('article_stay_only');
  else if (otherDuration) badge = t('article_other_duration');
  else if (orderable) {
    badge =
      quote!.remaining === null
        ? t('article_available')
        : t('article_free_count', { count: quote!.remaining });
  }

  const button = el(
    'button',
    { type: 'button', class: 'bu-article-order', disabled: !openable },
    openable
      ? t('order')
      : isStandalone(article)
        ? t('article_unavailable')
        : t('article_add_with_stay')
  );
  button.addEventListener('click', () => onOrder(article));

  return el(
    'article',
    { class: 'bu-article-card' },
    el(
      'div',
      { class: 'bu-article-image' },
      article.image_url
        ? el('img', { src: article.image_url, alt: '', loading: 'lazy' })
        : null,
      el('span', { class: 'bu-article-badge' }, badge)
    ),
    el(
      'div',
      { class: 'bu-article-body' },
      el('span', { class: 'bu-article-muted' }, article.category?.name),
      el('h3', {}, article.name),
      el('p', {}, article.short_description),
      quote?.priced && quote.sub_total !== null
        ? el(
            'strong',
            { class: 'bu-article-price' },
            money(quote.sub_total, quote.currency)
          )
        : null,
      deposit > 0
        ? el(
            'span',
            { class: 'bu-article-muted' },
            t('article_deposit_per_unit', {
              amount: money(deposit, article.currency)
            })
          )
        : null
    ),
    button
  );
}

export function createSearchView({
  config,
  isActive,
  choice,
  currencies,
  onChoice,
  onOrder,
  cart,
  onCheckout
}: SearchViewOptions): HTMLElement {
  let current = { ...choice };
  let articles: Article[] | null = null;
  let category = choice.category ?? '';
  let onlyAvailable = choice.onlyAvailable ?? false;
  let results: Result[] = [];
  let run = 0;

  const summary = el('p', { class: 'bu-article-muted', role: 'status' });
  const list = el('div', { class: 'bu-article-grid' });
  const pills = el('div', { class: 'bu-pills' });
  const categorySelect = select('category', [['', t('all_categories')]], '');
  const only = el('input', { type: 'checkbox', name: 'only' });
  only.checked = onlyAvailable;
  const filters = el(
    'form',
    { class: 'bu-article-filters' },
    el('span', { class: 'bu-article-filters-title' }, t('filters')),
    pills,
    field(
      t('date'),
      el('input', {
        type: 'date',
        name: 'date',
        value: current.date,
        min: addDays(new Date(), 0)
      })
    ),
    field(
      t('start_time'),
      select(
        'time',
        HOURS.map((hour) => [hour, hour]),
        current.time
      )
    ),
    field(
      t('duration'),
      select(
        'minutes',
        DURATIONS.map((value) => [String(value), durationLabel(value)]),
        String(current.minutes)
      )
    ),
    field(
      t('quantity'),
      select(
        'quantity',
        QUANTITIES.map((value) => [String(value), String(value)]),
        String(current.quantity)
      )
    ),
    field(t('category'), categorySelect),
    currencies.length
      ? field(
          t('currency'),
          select(
            'currency',
            currencies.map((code) => [code, code]),
            current.currency!
          )
        )
      : null,
    el(
      'label',
      { class: 'bu-article-check' },
      only,
      el('span', {}, t('only_available'))
    )
  );
  const toggle = el(
    'button',
    {
      type: 'button',
      class: 'bu-article-fab',
      'aria-expanded': 'false'
    },
    t('filters')
  );
  const backdrop = el('div', { class: 'bu-article-backdrop', hidden: true });
  const apply = el(
    'button',
    { type: 'button', class: 'bu-article-apply' },
    t('show_results')
  );
  filters.append(apply);

  /** Opens or closes the phone bottom sheet. */
  function setSheet(open: boolean): void {
    const wasOpen = filters.classList.contains('bu-open');
    filters.classList.toggle('bu-open', open);
    backdrop.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) filters.querySelector<HTMLElement>('input, select')!.focus();
    else if (wasOpen) toggle.focus();
  }
  toggle.addEventListener('click', () => setSheet(true));
  [backdrop, apply].forEach((node) =>
    node.addEventListener('click', () => setSheet(false))
  );
  filters.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setSheet(false);
    if (event.key !== 'Tab' || !filters.classList.contains('bu-open')) return;
    // Keep keyboard focus inside the open sheet.
    const controls = Array.from(
      filters.querySelectorAll<HTMLElement>('button, input, select')
    );
    const edge = event.shiftKey ? controls[0] : controls[controls.length - 1];
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? controls[controls.length - 1] : controls[0]).focus();
  });

  function pill(label: string, remove: () => void): HTMLElement {
    const node = el(
      'button',
      { type: 'button', class: 'bu-pill' },
      el('span', {}, label),
      el('span', { class: 'bu-pill-remove', 'aria-hidden': 'true' }, '×')
    );
    node.addEventListener('click', () => {
      remove();
      render();
    });
    return node;
  }

  function render(): void {
    current = { ...current, category, onlyAvailable };
    onChoice(current);
    const matching = results.filter(
      (result) =>
        (!category || result.article.category?.name === category) &&
        (!onlyAvailable || isOrderable(result))
    );
    pills.replaceChildren(
      ...[
        category
          ? pill(category, () => {
              category = '';
              categorySelect.value = '';
            })
          : null,
        onlyAvailable
          ? pill(t('only_available'), () => {
              onlyAvailable = false;
              only.checked = false;
            })
          : null
      ].filter((node): node is HTMLElement => node !== null)
    );
    summary.textContent = [
      t('articles_count', { count: matching.length }),
      dateLabel(current.date),
      `${current.time}, ${durationLabel(current.minutes)}`
    ].join(' · ');
    if (matching.length === 0) {
      list.replaceChildren(el('p', {}, t('no_articles_found')));
      return;
    }
    list.replaceChildren(
      ...matching.map((result) => card(result, current.minutes, onOrder))
    );
  }

  async function quote(article: Article): Promise<Result> {
    if (!isStandalone(article)) return { article, quote: null };
    const window =
      article.article_type === 'sellable'
        ? undefined
        : buildWindow(
            current.date,
            current.time,
            current.minutes,
            article.time_zone
          );
    try {
      return {
        article,
        quote: await fetchQuote(
          config,
          article.code,
          current.quantity,
          window,
          current.currency
        )
      };
    } catch {
      return { article, quote: null };
    }
  }

  async function search(): Promise<void> {
    const mine = ++run;
    summary.textContent = t('loading');
    try {
      if (!articles) {
        // A whole-stay article only exists as part of a house booking.
        articles = (await fetchArticles(config)).filter(
          (article) => !isWholeStay(article)
        );
        const names = articles
          .map((article) => article.category?.name)
          .filter((name): name is string => !!name);
        categorySelect.append(
          ...[...new Set(names)].map((name) =>
            el('option', { value: name }, name)
          )
        );
        categorySelect.value = category;
      }
      const quoted = await Promise.all(articles.map(quote));
      if (mine !== run || !isActive()) return;
      results = quoted;
      render();
    } catch (error) {
      if (mine !== run || !isActive()) return;
      summary.textContent = '';
      list.replaceChildren(errorBox(error));
    }
  }

  filters.addEventListener('submit', (event) => event.preventDefault());
  filters.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.name === 'category') {
      category = target.value;
      render();
    } else if (target.name === 'only') {
      onlyAvailable = target.checked;
      render();
    } else if (target.value) {
      current = {
        ...current,
        [target.name]: ['date', 'time', 'currency'].includes(target.name)
          ? target.value
          : Number(target.value)
      };
      onChoice(current);
      void search();
    }
  });

  let basket: HTMLElement | null = null;
  if (cart.length) {
    const checkout = el(
      'button',
      { type: 'button', class: 'bu-article-order' },
      t('checkout')
    );
    checkout.addEventListener('click', onCheckout);
    basket = el(
      'div',
      { class: 'bu-article-cart' },
      el(
        'span',
        {},
        `${t('in_your_order', { count: cart.length })} · ${dueLabel(cart)}`
      ),
      checkout
    );
  }

  void search();

  return el(
    'div',
    { class: 'bu-article-search' },
    filters,
    backdrop,
    toggle,
    el(
      'div',
      { class: 'bu-article-results' },
      el('h2', {}, t('articles_title')),
      summary,
      basket,
      list
    )
  );
}
