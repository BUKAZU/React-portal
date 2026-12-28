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
  type BookingArticleLine,
  type RefusedLine
} from '../../_lib/article_extras';
import {
  durationOptions,
  startOptions,
  wallClock,
  type Slot
} from '../../_lib/article_times';
import {
  isWithin,
  overlappingQuantity,
  quantityToCheck,
  type BookedWindow
} from '../../_lib/article_overlap';
import { el } from '../../_lib/dom';
import {
  chips,
  dateLabel,
  depositNote,
  durationLabel,
  errorMessage,
  field,
  money,
  periodLabel,
  select
} from './shared';

/**
 * What the guest added. It outlives the view, so that a view built anew, such
 * as for another language, starts with it.
 */
export interface ExtrasMemory {
  picks: Map<string, Pick[]>;
  /** The line of each article that is open for editing. */
  opened: Map<string, number>;
  lastId: number;
  /** The stay the lines are for. */
  stay: StayDates;
}

export const createExtrasMemory = (): ExtrasMemory => ({
  picks: new Map(),
  opened: new Map(),
  lastId: 0,
  stay: { arrival_date: '', departure_date: '' }
});

interface ExtrasOptions {
  memory?: ExtrasMemory;
  config: ApiConfig;
  objectCode: string;
  articles: Article[];
  currency?: string;
  /** `incomplete` lists added articles that cannot be booked as chosen. */
  onChange: (lines: BookingArticleLine[], incomplete: string[]) => void;
}

export interface ExtrasView {
  element: HTMLElement;
  /** The same articles with other texts. */
  setArticles: (articles: Article[]) => void;
  setStay: (arrival: string, departure: string) => void;
  /** The booking was refused: points the guest at the lines in its way. */
  refuse: (refused: RefusedLine[]) => void;
  /** The price was refused: marks the lines, the guest is not booking yet. */
  refusePrice: (refused: RefusedLine[]) => void;
  /** Points the guest at the added lines that cannot be booked as chosen. */
  showIncomplete: () => void;
  /** Something was taken, but the API does not say what: check every line. */
  recheck: () => void;
  /** Call before dropping the view: late answers are ignored from then on. */
  dispose: () => void;
}

/** One line of an article; a rental can have several. */
interface Pick {
  id: number;
  date: string;
  minutes: number;
  time: string | null;
  start: string | null;
  quantity: number;
  windows: TimeWindow[];
  quote: ArticleQuote | null;
  loading: boolean;
  problem: string;
  /** It cannot be had, as opposed to a request that failed. */
  unavailable: boolean;
  run: number;
  /** Refused by the API: kept out until the guest changes the article. */
  refused: boolean;
  /** The line as last reported; null once the guest changed it. */
  sent: BookingArticleLine | null;
  /** The notice names it, for as long as it cannot be booked. */
  named: boolean;
  /** Its name when it was refused, if the guest changed it since. */
  refusedAs: string | null;
  /** It is moving: once it has its time, waiting lines can look for one. */
  makesRoom: boolean;
}

/** How a line stands next to the other lines of its article. */
interface Standing {
  bookable: boolean;
  /** Units the earlier lines take at the same time. */
  earlier: number;
}

/** With this few articles, search controls would only be in the way. */
const SEARCH_FROM = 4;
const SHOWN_FIRST = 3;
const LOW_STOCK = 5;

export function createExtrasView({
  config,
  objectCode,
  articles: offered,
  currency,
  onChange,
  memory = createExtrasMemory()
}: ExtrasOptions): ExtrasView {
  let articles = offered;
  const { picks, opened } = memory;
  /** Free windows per `code|date|quantity`. */
  const freeWindows = new Map<string, TimeWindow[]>();
  const fetching = new Map<string, Promise<void>>();
  const searchable = articles.length >= SEARCH_FROM;
  let days: string[] = [];
  let query = '';
  let type = '';
  let category = '';
  let day = '';
  let time = '';
  let showAll = false;
  let disposed = false;
  /** Elements made inert while the full screen panel is open. */
  let covered: Element[] = [];

  /** Which line each line reported for this stay was, also after it changed. */
  let sentBy = new WeakMap<BookingArticleLine, Pick>();
  /** The guest tried to book. */
  let notMade = false;
  /** What the notice says that is not about a line in the way. */
  let messages: string[] = [];
  /** What was in the way of the booking is solved. */
  let ready = false;
  /** What the notice says now, so it is only replaced by something else. */
  let noticeShown = '';

  const heading = el('h2', { tabindex: '-1' }, t('extras_title'));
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
    heading,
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

  const linesOf = (code: string): Pick[] => picks.get(code) ?? [];

  function windowOf(start: string, minutes: number): TimeWindow {
    return {
      starts_at: start,
      ends_at: new Date(Date.parse(start) + minutes * 60_000).toISOString()
    };
  }

  const booked = (pick: Pick): BookedWindow => ({
    ...windowOf(pick.start!, pick.minutes),
    quantity: pick.quantity
  });

  /** Units the guest's other lines take while `pick` would start at `at`. */
  function ownAt(article: Article, pick: Pick, at: string): number {
    const others = linesOf(article.code).filter(
      (other) =>
        // A line that cannot be had itself takes nothing.
        other !== pick && !other.refused && !other.unavailable && other.start
    );
    return overlappingQuantity(
      windowOf(at, pick.minutes),
      others.map(booked),
      article
    );
  }

  /**
   * Like the API: a line counts what the lines before it take, so only the
   * later of two clashing lines is held back.
   */
  function standings(article: Article): Map<Pick, Standing> {
    const accepted: BookedWindow[] = [];
    return new Map(
      linesOf(article.code).map((pick) => {
        const timed = isTimed(article);
        const earlier =
          timed && pick.start
            ? overlappingQuantity(
                windowOf(pick.start, pick.minutes),
                accepted,
                article
              )
            : 0;
        const remaining = pick.quote?.remaining;
        const bookable =
          !pick.refused &&
          !pick.loading &&
          !!pick.quote &&
          pick.quote.available &&
          pick.quote.priced &&
          (!timed ||
            (!!pick.start &&
              (remaining == null || pick.quantity + earlier <= remaining)));
        if (bookable && timed) accepted.push(booked(pick));
        return [pick, { bookable, earlier }];
      })
    );
  }

  /**
   * The line as the price and booking requests need it. It stays the same
   * object while nothing changes, which is how a refusal finds its line.
   */
  function toLine(article: Article, pick: Pick): BookingArticleLine {
    const line: BookingArticleLine = {
      code: article.code,
      quantity: pick.quantity,
      ...(isTimed(article) && {
        starts_at: pick.start!,
        duration_minutes: pick.minutes
      })
    };
    if (JSON.stringify(line) !== JSON.stringify(pick.sent)) {
      pick.sent = line;
      sentBy.set(line, pick);
    }
    return pick.sent!;
  }

  function emit(): void {
    if (disposed) return;
    const lines: BookingArticleLine[] = [];
    const incomplete: string[] = [];
    articles.forEach((article) => {
      standings(article).forEach(({ bookable }, pick) => {
        if (!bookable) {
          incomplete.push(article.code);
          return;
        }
        lines.push(toLine(article, pick));
      });
    });
    onChange(lines, incomplete);
  }

  function update(): void {
    emit();
    render();
    // What the guest was pointed at can turn out to be fine.
    if (dropSolved() && !inTheWay().length && notMade) {
      // Something else can be in the way by now. If not, say that it works:
      // the guest pressed the button in vain.
      const left = blocked();
      left.forEach((_article, pick) => (pick.named = true));
      ready = !left.size;
      notMade = !ready;
    }
    renderNotice();
  }

  /** The added lines that cannot be booked as chosen. */
  function blocked(): Map<Pick, Article> {
    const found = new Map<Pick, Article>();
    articles.forEach((article) =>
      standings(article).forEach(({ bookable }, pick) => {
        if (!bookable) found.set(pick, article);
      })
    );
    return found;
  }

  /** Stops naming the lines that can be booked; tells whether there were any. */
  function dropSolved(): boolean {
    let dropped = false;
    articles.forEach((article) => {
      // What a loading line will take from the later ones is not known yet.
      let unsure = false;
      standings(article).forEach(({ bookable }, pick) => {
        unsure = unsure || pick.loading;
        if (!pick.named || !bookable || unsure) return;
        pick.named = false;
        dropped = true;
      });
    });
    return dropped;
  }

  const nameOf = (article: Article, pick: Pick): string =>
    isTimed(article)
      ? `${article.name} (${lineTitle(article, pick)})`
      : article.name;

  /** Why a line is in the way, in words. */
  function reason(article: Article, pick: Pick): string {
    const name = nameOf(article, pick);
    if (!pick.refused) {
      if (pick.loading) return `${name}: ${t('loading')}`;
      // The request failed, which says nothing about the article.
      if (pick.problem && !pick.unavailable) return `${name}: ${pick.problem}`;
    }
    return t('extra_refused', { name });
  }

  /** What the notice says about each line in the way of the booking. */
  function inTheWay(): { article: Article; pick: Pick; text: string }[] {
    const lines: { article: Article; pick: Pick; text: string }[] = [];
    articles.forEach((article) =>
      linesOf(article.code).forEach((pick) => {
        if (pick.named) {
          lines.push({ article, pick, text: reason(article, pick) });
        } else if (pick.refusedAs) {
          const text = t('extra_refused', { name: pick.refusedAs });
          lines.push({ article, pick, text });
        }
      })
    );
    return lines;
  }

  /** Names the lines in the way, with a way to remove them. */
  function renderNotice(): void {
    const lines = inTheWay();
    const says = JSON.stringify([
      notMade,
      messages,
      ready,
      lines.map(({ text, pick }) => [pick.id, pick.named, text])
    ]);
    if (says === noticeShown) return;
    noticeShown = says;
    const active = document.activeElement as HTMLElement | null;
    const focused = notice.contains(active) ? active!.dataset.focus : undefined;
    notice.classList.toggle('bu-ready', ready);
    notice.replaceChildren(
      ...(notMade ? [el('strong', {}, t('booking_not_made'))] : []),
      ...messages.map((text) => el('p', {}, text)),
      ...(ready ? [el('p', {}, t('extras_ready'))] : []),
      ...lines.map(({ text, article, pick }) =>
        el(
          'p',
          {},
          text,
          ' ',
          // The line as it is now was not refused.
          pick.named && removeButton(article, pick)
        )
      )
    );
    if (!focused) return;
    // Never on to the button of another line: that would remove it as well.
    const same = notice.querySelector<HTMLElement>(`[data-focus="${focused}"]`);
    (same ?? heading).focus();
  }

  function removeButton(article: Article, pick: Pick): HTMLElement {
    const node = button(t('remove'), 'bu-link-button', () =>
      remove(article, pick)
    );
    node.setAttribute('aria-label', `${t('remove')} ${nameOf(article, pick)}`);
    node.setAttribute('data-focus', `${pick.id}|notice`);
    return node;
  }

  /** Replaces the notice by something that is not about lines in the way. */
  function showNotice(...texts: string[]): void {
    picks.forEach((lines) =>
      lines.forEach((pick) =>
        Object.assign(pick, { named: false, refusedAs: null })
      )
    );
    notMade = ready = false;
    messages = texts;
    // Said again when it happens again.
    noticeShown = '';
    renderNotice();
  }

  const windowsKey = (code: string, date: string, quantity: number): string =>
    `${code}|${date}|${quantity}`;

  /** Fetches the free windows once; an unknown answer may be asked again. */
  function loadWindows(
    article: Article,
    date: string,
    quantity: number
  ): Promise<void> {
    const key = windowsKey(article.code, date, quantity);
    const known = fetching.get(key);
    if (known) return known;
    const request: Promise<void> = fetchFreeWindows(
      config,
      article.code,
      date,
      quantity,
      objectCode
    ).then(
      (windows) => {
        // Asked before the windows were forgotten: out of date by now.
        if (fetching.get(key) !== request) return;
        freeWindows.set(key, windows);
        render();
      },
      () => {
        if (fetching.get(key) === request) fetching.delete(key);
      }
    );
    fetching.set(key, request);
    return request;
  }

  function forgetWindows(): void {
    freeWindows.clear();
    fetching.clear();
  }

  const sharedQuantity = (article: Article, pick: Pick, at: string): number =>
    quantityToCheck(
      pick.quantity,
      ownAt(article, pick, at),
      article.max_quantity_per_order
    );

  /** Whether a start time fits next to the guest's own lines. */
  function fits(article: Article, pick: Pick, at: string): boolean {
    const total = sharedQuantity(article, pick, at);
    if (!total) return true;
    const windows = freeWindows.get(windowsKey(article.code, pick.date, total));
    if (!windows) {
      // Offered until known; the quote still has the last word.
      void loadWindows(article, pick.date, total);
      return true;
    }
    return isWithin(windowOf(at, pick.minutes), windows);
  }

  async function reload(article: Article, pick: Pick): Promise<void> {
    const mine = ++pick.run;
    const stale = (): boolean =>
      mine !== pick.run || !linesOf(article.code).includes(pick);
    Object.assign(pick, {
      loading: true,
      quote: null,
      problem: '',
      unavailable: false
    });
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
        let slot = slots.find((option) => option.at === pick.start);
        if (!pick.start) {
          // Another line can take a time while this one waits for an answer,
          // which asks for more units than were looked up.
          const asked = new Set<number>([0]);
          const unasked = (): number[] =>
            slots
              .map((option) => sharedQuantity(article, pick, option.at))
              .filter((total) => !asked.has(total));
          for (let more = unasked(); more.length; more = unasked()) {
            more.forEach((total) => asked.add(total));
            await Promise.all(
              more.map((total) => loadWindows(article, pick.date, total))
            );
            if (stale()) return;
          }
          const open = slots.filter((option) => fits(article, pick, option.at));
          slot =
            open.find((option) => option.time === pick.time) ??
            open.find((option) => !ownAt(article, pick, option.at)) ??
            open[0];
        }
        pick.start = slot?.at ?? pick.start;
        pick.time = slot?.time ?? pick.time;
        if (slot) {
          window = windowOf(slot.at, pick.minutes);
        } else {
          pick.unavailable = true;
          pick.problem = t(
            pick.start && slots.length ? 'time_taken' : 'no_times_available'
          );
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
          isWholeStay(article) ? memory.stay : undefined
        );
        if (stale()) return;
        pick.quote = quote;
        if (!quote.available || !quote.priced) {
          pick.unavailable = true;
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
    if (pick.makesRoom) {
      pick.makesRoom = false;
      retryWaiting(article, pick);
    }
  }

  /** Room came free: lines that found no time look for one again. */
  function retryWaiting(article: Article, moved?: Pick): void {
    if (disposed || !isTimed(article)) return;
    linesOf(article.code)
      .filter((pick) => pick !== moved && !pick.start && !pick.loading)
      .forEach((pick) => void reload(article, pick));
  }

  /**
   * The guest changed the article, or this line of it: what was refused may
   * fit now.
   */
  function touched(code: string, changed?: Pick): void {
    linesOf(code).forEach((pick) => {
      pick.refused = false;
      pick.refusedAs = null;
      if (pick === changed) pick.named = false;
    });
    messages = [];
    ready = false;
    // Another line can still be in the way.
    if (!inTheWay().length) notMade = false;
    renderNotice();
  }

  function add(article: Article): void {
    const lines = linesOf(article.code);
    const last = lines[lines.length - 1];
    const taken = lines.map((line) => line.date);
    const pick: Pick = {
      id: ++memory.lastId,
      date: day || (days.find((value) => !taken.includes(value)) ?? days[0]),
      minutes: last?.minutes ?? durationOptions(article)[0],
      time: time || (last?.time ?? null),
      start: null,
      quantity: 1,
      windows: [],
      quote: null,
      loading: true,
      problem: '',
      unavailable: false,
      run: 0,
      refused: false,
      sent: null,
      named: false,
      refusedAs: null,
      makesRoom: false
    };
    touched(article.code);
    picks.set(article.code, [...lines, pick]);
    opened.set(article.code, pick.id);
    void reload(article, pick);
  }

  /** Takes out one line, or without one the whole article. */
  function remove(article: Article, pick?: Pick): void {
    const { code } = article;
    const rest = pick ? linesOf(code).filter((line) => line !== pick) : [];
    if (rest.length) picks.set(code, rest);
    else picks.delete(code);
    touched(code);
    update();
    retryWaiting(article);
  }

  /** Whether the article has room on the filtered day; undefined while unknown. */
  function freeOnDay(article: Article): boolean | undefined {
    if (!day || !isTimed(article)) return undefined;
    const windows = freeWindows.get(windowsKey(article.code, day, 1));
    if (!windows) return undefined;
    const slots = slotsFor(article, windows, durationOptions(article)[0]);
    return time ? slots.some((slot) => slot.time === time) : slots.length > 0;
  }

  function loadDay(): void {
    if (!day) return;
    // Unknown availability simply shows no badge.
    articles
      .filter(isTimed)
      .forEach((article) => void loadWindows(article, day, 1));
  }

  function configurator(
    article: Article,
    pick: Pick,
    { bookable, earlier }: Standing
  ): HTMLElement {
    const service = article.article_type === 'service';
    const durations = durationOptions(article);
    const change = (values: Partial<Pick>): void => {
      touched(article.code, pick);
      Object.assign(pick, values, { sent: null, makesRoom: true });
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
          `${pick.id}|${name}|${node.dataset.value}`
        )
      );
      return [
        el('span', {}, label),
        el('div', { class: `bu-chips bu-extra-${name}` }, ...nodes)
      ];
    };
    const step = (delta: number, label: string, symbol: string) => {
      const node = button(symbol, 'bu-chip', () => {
        let max = article.max_quantity_per_order ?? 10;
        const own =
          isTimed(article) && pick.start ? ownAt(article, pick, pick.start) : 0;
        const remaining = pick.quote?.remaining;
        if (delta > 0 && own && remaining != null) {
          max = Math.max(pick.quantity, Math.min(max, remaining - own));
        }
        const quantity = Math.min(max, Math.max(1, pick.quantity + delta));
        if (quantity !== pick.quantity) change({ quantity });
      });
      node.setAttribute('aria-label', label);
      node.setAttribute('data-focus', `${pick.id}|step|${delta}`);
      return node;
    };
    const slots = slotsFor(article, pick.windows, pick.minutes);
    const open = slots.filter(
      (slot) => slot.at === pick.start || fits(article, pick, slot.at)
    );
    const own = pick.start ? ownAt(article, pick, pick.start) : 0;
    let ownNote = '';
    if (isTimed(article) && open.length < slots.length) {
      ownNote = t('extra_times_hidden');
    } else if (isTimed(article) && own) {
      ownNote = t('extra_already_booked', { count: own });
    }
    let ends = '';
    if (slots.some((slot) => slot.at === pick.start)) {
      const end = Date.parse(pick.start!) + pick.minutes * 60_000;
      const [date, at] = wallClock(end, article.time_zone).split(' ');
      ends = t(service ? 'ends_at' : 'return_at', {
        time: `${dateLabel(date)}, ${at}`
      });
    }
    if (isWholeStay(article) && bookable) {
      const nights = stayNights(
        memory.stay.arrival_date,
        memory.stay.departure_date
      );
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
    const deposit = Number(pick.quote?.deposit_total);
    const problem = problemOf(pick, { bookable, earlier });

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
                open.map((slot) => slot.at),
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
      ownNote ? el('span', { class: 'bu-extra-note' }, ownNote) : null,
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
          pick.loading ? t('loading') : problem || ends
        ),
        bookable
          ? el(
              'strong',
              {},
              money(pick.quote!.sub_total!, pick.quote!.currency)
            )
          : null
      ),
      pick.quote?.pay_on_site
        ? el('span', { class: 'bu-article-muted' }, t('to_pay_on_site'))
        : null,
      deposit > 0
        ? el(
            'span',
            { class: 'bu-article-muted' },
            depositNote(deposit, pick.quote!.currency, pick.quote!.pay_on_site)
          )
        : null
    );
  }

  /** What keeps a line out of the booking, in words. */
  function problemOf(pick: Pick, { bookable, earlier }: Standing): string {
    if (pick.problem) return pick.problem;
    if (pick.refused) return t('article_unavailable');
    return !bookable && !pick.loading && earlier
      ? t('extra_already_booked', { count: earlier })
      : '';
  }

  /** `Sun 27 Dec, 09:00 – 11:00 · 2 h`, or only the day while unknown. */
  function lineTitle(article: Article, pick: Pick): string {
    if (!pick.start) return dateLabel(pick.date);
    const { starts_at, ends_at } = windowOf(pick.start, pick.minutes);
    return periodLabel(starts_at, ends_at, article.time_zone);
  }

  /** A line of an article that has several, opened one at a time. */
  function lineRow(
    article: Article,
    pick: Pick,
    standing: Standing
  ): HTMLElement {
    const open = opened.get(article.code) === pick.id;
    const title = lineTitle(article, pick);
    const problem = problemOf(pick, standing);
    const toggle = button(
      t(open ? 'close' : 'change'),
      'bu-link-button',
      () => {
        if (open) opened.delete(article.code);
        else opened.set(article.code, pick.id);
        render();
      }
    );
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('data-focus', `${pick.id}|open`);
    const drop = button(t('remove'), 'bu-link-button', () =>
      remove(article, pick)
    );
    drop.setAttribute('aria-label', `${t('remove')} ${title}`);

    return el(
      'div',
      { class: 'bu-extra-line', 'data-line': String(pick.id) },
      el(
        'div',
        { class: 'bu-extra-line-head' },
        el(
          'div',
          {},
          el('strong', {}, title),
          el(
            'span',
            { class: problem ? 'bu-extra-full' : 'bu-article-muted' },
            [`${pick.quantity} ×`, problem].filter(Boolean).join(' · ')
          )
        ),
        standing.bookable
          ? el(
              'strong',
              {},
              money(pick.quote!.sub_total!, pick.quote!.currency)
            )
          : null,
        el('span', { class: 'bu-extra-line-actions' }, toggle, drop)
      ),
      open ? configurator(article, pick, standing) : null
    );
  }

  function row(article: Article): HTMLElement {
    const lines = linesOf(article.code);
    const several = lines.length > 1;
    const [first] = lines;
    const standing = standings(article);
    const free = freeOnDay(article);
    const stock =
      !isTimed(article) &&
      first?.quote?.remaining != null &&
      first.quote.remaining > 0 &&
      first.quote.remaining <= LOW_STOCK
        ? t('only_left', { count: first.quote.remaining })
        : '';
    const basis = article.stay_price_basis;
    const toggle = several
      ? el('strong', {}, t('extra_times_added', { count: lines.length }))
      : first
        ? button(t('remove'), 'bu-link-button', () => remove(article))
        : button(t('add'), 'bu-extra-secondary', () => add(article));
    toggle.setAttribute('data-focus', `${article.code}|toggle`);
    let another: HTMLElement | null = null;
    if (first && isTimed(article)) {
      another = button(
        `+ ${t('extra_add_time')}`,
        'bu-extra-secondary bu-extra-another',
        () => add(article)
      );
      another.setAttribute('data-focus', `${article.code}|another`);
    }

    return el(
      'div',
      {
        class: `bu-extra-item${first ? ' bu-added' : ''}`,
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
        free === false && !first ? null : toggle
      ),
      ...(several
        ? lines.map((pick) => lineRow(article, pick, standing.get(pick)!))
        : first
          ? [configurator(article, first, standing.get(first)!)]
          : []),
      another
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

  /** Whether the line still starts and ends between arrival and departure. */
  function withinStay(article: Article, pick: Pick): boolean {
    if (!days.includes(pick.date)) return false;
    if (!pick.start) return true;
    const { ends_at } = windowOf(pick.start, pick.minutes);
    const end = wallClock(ends_at, article.time_zone).slice(0, 10);
    return end <= days[days.length - 1];
  }

  /** The line that was sent as `line`, if the guest still has it. */
  function senderOf(code: string, line: BookingArticleLine): Pick | undefined {
    const pick = sentBy.get(line);
    return pick && linesOf(code).includes(pick) ? pick : undefined;
  }

  /**
   * The lines a refusal can be about. Not told which: any that was sent can be
   * the one. Leaving them all in would have the same request refused again and
   * again.
   */
  function suspects({ code, line, sent }: RefusedLine): BookingArticleLine[] {
    if (line) return [line];
    if (sent) return sent;
    return linesOf(code)
      .map((pick) => pick.sent!)
      .filter(Boolean);
  }

  /** The lines the API refused, as far as they are still as they were sent. */
  function findRefused(refused: RefusedLine[]): Map<Pick, Article> {
    const found = new Map<Pick, Article>();
    refused.forEach((refusal) => {
      const article = articles.find((item) => item.code === refusal.code);
      if (!article) return;
      suspects(refusal).forEach((line) => {
        const pick = senderOf(refusal.code, line);
        if (pick?.sent === line) found.set(pick, article);
      });
    });
    return found;
  }

  /** Names refused lines that the guest changed while the booking was sent. */
  function nameChanged(refused: RefusedLine[]): void {
    refused.forEach((refusal) => {
      const { code, line } = refusal;
      const sent = suspects(refusal);
      // One of them is still as it was sent, and is pointed at itself.
      if (sent.some((item) => senderOf(code, item)?.sent === item)) return;
      const pick = sent
        .map((item) => senderOf(code, item))
        .find((sender) => sender);
      // Removed, or sent for other dates: nothing left to solve.
      if (!pick) return;
      const article = articles.find((item) => item.code === code)!;
      pick.refusedAs = article.name;
      if (line && isTimed(article)) {
        const { starts_at, ends_at } = windowOf(
          line.starts_at!,
          line.duration_minutes!
        );
        pick.refusedAs += ` (${periodLabel(starts_at, ends_at, article.time_zone)})`;
      }
    });
  }

  function forgetChanged(): void {
    picks.forEach((lines) => lines.forEach((pick) => (pick.refusedAs = null)));
  }

  /** Points at the lines in the way, and looks what is free now. */
  function holdUp(found: Map<Pick, Article>): void {
    found.forEach((_article, pick) =>
      Object.assign(pick, { named: true, refusedAs: null })
    );
    ready = false;
    renderNotice();
    forgetWindows();
    loadDay();
    articles.forEach((article) =>
      linesOf(article.code)
        // A line that is loading may be waiting for what was just forgotten.
        .filter((pick) => found.has(pick) || pick.loading)
        .forEach((pick) => void reload(article, pick))
    );
  }

  /** The same for a guest who tried to book: this is what has to be solved. */
  function holdUpBooking(found: Map<Pick, Article>): void {
    notMade = true;
    messages = [];
    found.forEach((article, pick) => opened.set(article.code, pick.id));
    holdUp(found);
    element.scrollIntoView?.({ block: 'center' });
  }

  return {
    element,
    setArticles(next) {
      articles = next;
      render();
      renderNotice();
    },
    setStay(arrival, departure) {
      // Lines from an earlier view of this stay are taken as they were.
      const restored =
        !days.length &&
        memory.stay.arrival_date === arrival &&
        memory.stay.departure_date === departure;
      days = stayDays(arrival, departure);
      memory.stay = { arrival_date: arrival, departure_date: departure };
      forgetWindows();
      if (!days.includes(day)) day = '';
      daySelect.replaceChildren(
        el('option', { value: '' }, t('any_day')),
        ...days.map((value) => el('option', { value }, dateLabel(value)))
      );
      daySelect.value = day;
      loadDay();

      // A refusal that is still to come is about the previous stay.
      sentBy = new WeakMap();
      const dropped: string[] = [];
      articles.forEach((article) => {
        if (!picks.has(article.code)) return;
        const kept = linesOf(article.code).filter((pick) => {
          if (!isTimed(article) || withinStay(article, pick)) return true;
          dropped.push(
            pick.start
              ? `${article.name} (${lineTitle(article, pick)})`
              : article.name
          );
          return false;
        });
        if (kept.length) picks.set(article.code, kept);
        else picks.delete(article.code);
        kept.forEach((pick) => {
          // A refusal can still come in for what the earlier view sent.
          if (!restored) Object.assign(pick, { refused: false, sent: null });
          else if (pick.sent) sentBy.set(pick.sent, pick);
          void reload(article, pick);
        });
      });
      // Showing a notice stops naming the lines in the way.
      if (!restored) {
        showNotice(...dropped.map((name) => t('extra_outside_stay', { name })));
      }
      update();
    },
    refuse(refused) {
      const found = findRefused(refused);
      found.forEach((_article, pick) => (pick.refused = true));
      forgetChanged();
      nameChanged(refused);
      holdUpBooking(found);
    },
    refusePrice(refused) {
      const found = findRefused(refused);
      found.forEach((_article, pick) => {
        // Already marked, by the booking or an earlier price.
        if (pick.refused) found.delete(pick);
        pick.refused = true;
      });
      if (found.size) holdUp(found);
    },
    showIncomplete() {
      const found = blocked();
      forgetChanged();
      holdUpBooking(found);
    },
    recheck() {
      showNotice(t('extras_clash_hint'));
      forgetWindows();
      loadDay();
      articles.forEach((article) =>
        linesOf(article.code).forEach((pick) => void reload(article, pick))
      );
    },
    dispose() {
      setOpen(false);
      disposed = true;
    }
  };
}
