import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  FormatIntl,
  formatDateKey,
  isAfter,
  isBefore,
  isSameMonth,
  LONG_DATE_FORMAT,
  MONTH_FORMAT,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths
} from '../../../_lib/date_helper';
import { t } from '../../../intl';
import { el } from '../../../_lib/dom';
import {
  fetchAvailability,
  type AvailabilityDiscount,
  type AvailabilityEntry,
  type AvailabilityResponse
} from '../../../_lib/availability';
import { observeFirstRow } from '../../../_lib/first_row';
import {
  chevronLeftIcon,
  chevronRightIcon,
  loadingIcon
} from '../../icons/plain';
import DayClasses, { isDepartureCandidate } from './DayClasses';
import type { HouseType } from '../../../types';
import type { BookingType } from '../calender_types';

/** The four portal colours as pills: arrival, booked, departure, discount. */
export function createLegend(houseType: string): HTMLElement {
  const item = (swatch: string, label: string): HTMLElement =>
    el(
      'div',
      { class: 'bu-legend-item' },
      el('span', { class: `legend-field bu-legend-swatch ${swatch}` }),
      label
    );
  return el(
    'div',
    { class: 'legend bu-legend' },
    item('arrival', t(`${houseType}.arrival_date`)),
    item('booked', t('booked')),
    item('departure', t(`${houseType}.departure_date`)),
    item('last_minute_discount', t('discount'))
  );
}

/** Short weekday names, Monday first. */
export function createWeekDays(month: Date): HTMLElement {
  const start = startOfWeek(month);
  return el(
    'div',
    { class: 'bu-weekdays bu-grid bu-grid-cols-7' },
    ...Array.from({ length: 7 }, (_, i) =>
      el(
        'div',
        { class: 'bu-calendar-col bu-text-center' },
        FormatIntl(addDays(start, i), { weekday: 'short' })
      )
    )
  );
}

/** Keeps the header's three-column layout when a side has no button. */
function navSpacer(): HTMLElement {
  return el('div', {
    class: 'bu-month-nav bu-month-nav-spacer',
    'aria-hidden': 'true'
  });
}

function navButton(
  label: string,
  icon: SVGSVGElement,
  onClick: () => void,
  disabled = false
): HTMLButtonElement {
  const button = el(
    'button',
    { type: 'button', class: 'bu-month-nav', 'aria-label': label, disabled },
    icon
  );
  button.addEventListener('click', onClick);
  return button;
}

/** The calendar's choice handlers and the state they act on. */
interface CellContext {
  house: HouseType;
  booking: () => BookingType;
  onDayClick: (day: AvailabilityEntry) => void;
  onHover: (date: Date, valid: boolean) => void;
  onUnhover: () => void;
}

/** A bookable cell, repainted in place when the choice changes. */
interface DayCell {
  node: HTMLElement;
  day: Date;
  entry: AvailabilityEntry;
  prevBooked?: AvailabilityEntry;
  monthStart: Date;
}

/** Nothing before the current month can be booked, so that is the floor. */
function atFloor(month: Date): boolean {
  return !isAfter(startOfMonth(month), startOfMonth(new Date()));
}

function isPast(day: Date): boolean {
  return isBefore(day, subDays(new Date(), 1));
}

/** A departure is being chosen: hovering previews the stay. */
function choosingDeparture(booking: BookingType): boolean {
  return booking.selectedDate !== null && booking.departureDate === null;
}

/** Updates the classes, tip and focusability of a cell for the choice. */
export function paintCell(
  cell: DayCell,
  booking: BookingType,
  house: HouseType,
  discounts: AvailabilityDiscount[]
): void {
  const { node, day, entry, prevBooked, monthStart } = cell;
  const past = isPast(day);
  const className = DayClasses({
    day,
    monthStart,
    discounts,
    buDate: entry,
    prevBooked,
    house,
    dates: booking
  });
  node.className = className;
  node.tabIndex = past ? -1 : 0;
  if (past) node.setAttribute('aria-disabled', 'true');
  else node.removeAttribute('aria-disabled');

  // Explain an invalid hover when the stay would be too short.
  const { arrivalDate, selectedDate } = booking;
  if (
    className.includes('bu-preview-invalid') &&
    arrivalDate &&
    selectedDate &&
    differenceInCalendarDays(day, selectedDate) < arrivalDate.min_nights
  ) {
    node.setAttribute(
      'data-bu-tip',
      t('minimum_nights', { minimum: arrivalDate.min_nights })
    );
  } else {
    node.removeAttribute('data-bu-tip');
  }
}

function createDayCell(
  day: Date,
  entry: AvailabilityEntry,
  prevBooked: AvailabilityEntry | undefined,
  monthStart: Date,
  context: CellContext
): DayCell {
  const node = el(
    'div',
    { role: 'button', 'aria-label': FormatIntl(day, LONG_DATE_FORMAT) },
    el('span', {}, FormatIntl(day, { day: 'numeric' }))
  );
  const select = (): void => {
    if (!isPast(day)) context.onDayClick(entry);
  };
  node.addEventListener('click', select);
  node.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select();
    }
  });
  node.addEventListener('mouseenter', () => {
    const booking = context.booking();
    if (choosingDeparture(booking) && !isPast(day)) {
      context.onHover(
        day,
        isDepartureCandidate({
          day,
          buDate: entry,
          prevBooked,
          dates: booking,
          house: context.house
        })
      );
    }
  });
  node.addEventListener('mouseleave', () => {
    if (choosingDeparture(context.booking())) context.onUnhover();
  });
  return { node, day, entry, prevBooked, monthStart };
}

/**
 * The day cells of one month, Monday-start weeks. Days of the neighbouring
 * months only keep the grid aligned; so does a day the API sent no entry for.
 */
export function createDays(
  month: Date,
  availabilities: AvailabilityEntry[],
  context: CellContext
): { node: HTMLElement; cells: DayCell[] } {
  const monthStart = startOfMonth(month);
  const end = endOfWeek(endOfMonth(monthStart));
  const byDate = new Map(availabilities.map((entry) => [entry.date, entry]));
  const nodes: HTMLElement[] = [];
  const cells: DayCell[] = [];

  for (let day = startOfWeek(monthStart); day <= end; day = addDays(day, 1)) {
    const entry = byDate.get(formatDateKey(day));
    if (!entry || !isSameMonth(day, monthStart)) {
      nodes.push(
        el(
          'div',
          { class: 'bu-day disabled', 'aria-hidden': 'true' },
          el('span', {}, FormatIntl(day, { day: 'numeric' }))
        )
      );
      continue;
    }
    const prevBooked = byDate.get(formatDateKey(subDays(day, 1)));
    const cell = createDayCell(day, entry, prevBooked, monthStart, context);
    cells.push(cell);
    nodes.push(cell.node);
  }

  return {
    node: el('div', { class: 'bu-days bu-grid bu-grid-cols-7' }, ...nodes),
    cells
  };
}

export interface MonthsProps {
  house: HouseType;
  numberOfMonths: number;
  numberOfMonthsInARow: number;
  /** The first visible month. */
  currentMonth: Date;
  config: {
    apiUrl: string;
    locale: string;
    portalCode: string;
    objectCode: string;
  };
  /** The visitor's choice so far, including the hover preview. */
  booking: BookingType;
  /** Pages the visible range; without it the calendar has no navigation. */
  onChangeMonth?: (month: Date) => void;
  onDayClick: (day: AvailabilityEntry) => void;
  onHover: (date: Date, valid: boolean) => void;
  onUnhover: () => void;
}

export interface MonthsView {
  update: (props: MonthsProps) => void;
  destroy: () => void;
}

function fetchKey({
  config,
  currentMonth,
  numberOfMonths
}: MonthsProps): string {
  return JSON.stringify([config, currentMonth.getTime(), numberOfMonths]);
}

/**
 * The months of the availability calendar, fetched for the whole visible
 * range in one request. Choosing dates only repaints the cells, so the
 * focused or hovered day stays the same element.
 */
export function mountMonths(
  container: HTMLElement,
  initial: MonthsProps
): MonthsView {
  let props = initial;
  let requestKey: string | null = null;
  let cancelFetch: (() => void) | null = null;
  let stopObserving: (() => void) | null = null;
  let data: AvailabilityResponse | null = null;
  let layout: { house: HouseType; perRow: number; nav: boolean } | null = null;
  let cells: DayCell[] = [];
  // The previous months stay on screen while the next ones load.
  let stale = false;

  const context: CellContext = {
    get house() {
      return props.house;
    },
    booking: () => props.booking,
    onDayClick: (day) => {
      if (!stale) props.onDayClick(day);
    },
    onHover: (date, valid) => {
      if (!stale) props.onHover(date, valid);
    },
    onUnhover: () => props.onUnhover()
  };

  function stopLayout(): void {
    stopObserving?.();
    stopObserving = null;
    layout = null;
    cells = [];
  }

  function showError(): void {
    stale = false;
    stopLayout();
    container.replaceChildren(el('div', {}, 'Error'));
  }

  function load(): void {
    cancelFetch?.();
    data = null;
    let cancelled = false;
    cancelFetch = () => {
      cancelled = true;
    };
    // Paging keeps the current months in place, dimmed, until the next ones
    // are in, so the calendar keeps its size and the stay bar under it does
    // not jump. Only the first load shows a spinner.
    const current = container.querySelector<HTMLElement>('.bu-months');
    if (current) {
      stale = true;
      current.setAttribute('aria-busy', 'true');
    } else {
      stopLayout();
      container.replaceChildren(el('div', {}, loadingIcon()));
    }

    const { config, currentMonth, numberOfMonths } = props;
    fetchAvailability({
      ...config,
      startsDate: startOfWeek(startOfMonth(currentMonth)),
      endDate: endOfWeek(
        endOfMonth(addMonths(currentMonth, numberOfMonths - 1))
      )
    }).then(
      (result) => {
        if (cancelled) return;
        data = result;
        try {
          build();
        } catch {
          // A response the grid cannot be drawn from is an error, not a
          // spinner (or dimmed grid) that never goes away.
          showError();
        }
      },
      () => {
        if (!cancelled) showError();
      }
    );
  }

  /** The label of the focused paging button, to focus it again after a rebuild. */
  function focusedNav(): string | null {
    const active = document.activeElement;
    return active instanceof HTMLElement &&
      container.contains(active) &&
      active.classList.contains('bu-month-nav')
      ? active.getAttribute('aria-label')
      : null;
  }

  /** Focuses the same paging button again, or the other one if it is disabled. */
  function restoreFocus(grid: HTMLElement, labelled: string | null): void {
    if (!labelled) return;
    const buttons = Array.from(
      grid.querySelectorAll<HTMLButtonElement>('button.bu-month-nav')
    ).filter((button) => !button.disabled);
    const target =
      buttons.find(
        (button) => button.getAttribute('aria-label') === labelled
      ) ?? buttons[0];
    target?.focus();
  }

  function build(): void {
    const refocus = focusedNav();
    stale = false;
    stopLayout();
    const response = data as AvailabilityResponse;
    const { house, numberOfMonths, currentMonth, onChangeMonth } = props;
    const perRow = props.numberOfMonthsInARow || 2;
    layout = { house, perRow, nav: Boolean(onChangeMonth) };

    const prevDisabled = atFloor(currentMonth);
    const rights: HTMLElement[] = [];
    const months: HTMLElement[] = [];
    for (let i = 0; i < numberOfMonths; i++) {
      const month = addMonths(currentMonth, i);
      const left =
        i === 0 && onChangeMonth
          ? navButton(
              t('previous_month'),
              chevronLeftIcon(),
              () => {
                // The button stays clickable on the dimmed grid while the
                // previous page loads, so check the floor for the month
                // that is now on its way, not the one shown.
                if (atFloor(props.currentMonth)) return;
                props.onChangeMonth?.(
                  subMonths(props.currentMonth, props.numberOfMonths)
                );
              },
              prevDisabled
            )
          : navSpacer();
      const right = navSpacer();
      rights.push(right);
      const days = createDays(month, response.availabilities, context);
      cells.push(...days.cells);
      months.push(
        el(
          'div',
          { class: 'bu-calendar calendar' },
          el(
            'div',
            { class: 'bu-month-header bu-bold' },
            left,
            el(
              'div',
              { class: 'bu-month-title bu-text-center' },
              el('span', {}, FormatIntl(month, MONTH_FORMAT))
            ),
            right
          ),
          createWeekDays(month),
          days.node
        )
      );
    }

    const grid = el('div', { class: 'bu-months' }, ...months);
    grid.style.setProperty('--bu-months-per-row', String(perRow));
    container.replaceChildren(grid);
    paint();

    if (!onChangeMonth) return;
    const next = navButton(t('next_month'), chevronRightIcon(), () =>
      props.onChangeMonth?.(addMonths(props.currentMonth, props.numberOfMonths))
    );
    // Next sits on the last month of the first row, so both arrows share the
    // top row; narrow screens wrap, so measure rather than trust the setting.
    stopObserving = observeFirstRow(grid, (length) => {
      // No months (the portal shows none): there is no header to put it on.
      if (rights.length === 0) return;
      const index = Math.min(Math.max(length, 1), numberOfMonths) - 1;
      // Take the button out first, so moving it never overwrites a header.
      rights.forEach((current, i) => {
        if (current === next && i !== index) {
          rights[i] = navSpacer();
          current.replaceWith(rights[i]);
        }
      });
      if (rights[index] !== next) {
        rights[index].replaceWith(next);
        rights[index] = next;
      }
    });
    // The first measure runs right away and has placed the next button.
    restoreFocus(grid, refocus);
  }

  function paint(): void {
    const discounts = (data as AvailabilityResponse).discounts;
    cells.forEach((cell) =>
      paintCell(cell, props.booking, props.house, discounts)
    );
  }

  function render(): void {
    const key = fetchKey(props);
    if (key !== requestKey) {
      requestKey = key;
      load();
      return;
    }
    if (!data) return;
    // Once the data is in, the grid is built, so there is a layout.
    const current = layout as NonNullable<typeof layout>;
    if (
      current.house !== props.house ||
      current.perRow !== (props.numberOfMonthsInARow || 2) ||
      current.nav !== Boolean(props.onChangeMonth)
    ) {
      build();
      return;
    }
    paint();
  }

  render();

  return {
    update(next) {
      props = next;
      render();
    },
    destroy() {
      cancelFetch?.();
      stopLayout();
      container.replaceChildren();
    }
  };
}
