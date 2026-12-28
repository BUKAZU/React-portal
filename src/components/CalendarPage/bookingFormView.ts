import { formatNumber, t } from '../../intl';
import {
  billableArticles,
  type BookingArticleLine,
  type RefusedLine
} from '../../_lib/article_extras';
import { buildBookingPayload } from '../../_lib/booking_payload';
import { el } from '../../_lib/dom';
import type { CreateBookingResponse } from '../../_lib/create_booking';
import { redirectTo } from '../../_lib/navigation';
import { getSessionIdentifier } from '../../_lib/Tracking';
import { whenChanged } from '../../_lib/when_changed';
import { createApiError } from '../Error/apiErrorView';
import { createDialog, createModal } from '../Modal/modal';
import { closeIcon } from '../icons/plain';
import type { AppPortalSite } from '../loadPortalSite';
import type { HouseType, LocaleType } from '../../types';
import type { CalendarAction } from './CalendarParts/calendarState';
import { mountBookingSummary } from './Summary/bookingSummary';
import type { PricesType } from './Summary/cost_types';
import type { BookingType } from './calender_types';
import {
  createDateStrip,
  mountDatePopover,
  type DatePopover,
  type DatePopoverProps
} from './datesView';
import { normalizeBookingField } from './formParts/BookingHelpers';
import { mountArticleExtras } from './formParts/articleExtrasView';
import { mountBookingFields } from './formParts/bookingFieldsView';
import { mountDiscount } from './formParts/discountView';
import { createFormStore, type FormStore } from './formParts/formStore';
import type {
  PossibleValues,
  SingleBookingFieldType
} from './formParts/form_types';
import { mountGuests } from './formParts/guestsView';
import { mountInsurances } from './formParts/insurancesView';
import type { PlainView } from './formParts/keyedView';
import { createSuccessMessage } from './formParts/messagesView';
import { mountOptionalCosts } from './formParts/optionalCostsView';
import {
  pageAfterBooking,
  submitBooking,
  trackFormError,
  unexpectedFailure,
  type BookingFailure
} from './formParts/submitBooking';
import type { Outcome } from './formParts/bookingSession';

/** The pitch picked on the campground map that is being booked. */
export interface Pitch {
  /** Null when the pitch is a whole accommodation. */
  instanceId: number | null;
  name: string;
}

export interface BookingFormProps {
  /** What the guest entered; from `createBookingStore`. */
  store: FormStore;
  /** The accommodation with the price of the stay. */
  house: HouseType;
  /** The house was fetched for other dates; the right one is on its way. */
  outdated: boolean;
  /** Why there is no price for the dates, if so. */
  problem: string | null;
  portalSite: AppPortalSite;
  config: {
    apiUrl: string;
    locale: LocaleType;
    portalCode: string;
    objectCode: string;
  };
  /** Undefined on single-currency portals. */
  currency: string | undefined;
  /** The stay as the calendar has it. */
  booking: BookingType;
  dispatch: (action: CalendarAction) => void;
  /** The pitch picked on the campground map, if any. */
  pitch: Pitch | null;
}

/** How long the confirmation stays before the calendar comes back. */
const RETURN_AFTER = 15000;

const stayKey = ({ arrivalDate, departureDate }: PossibleValues): string =>
  `${arrivalDate.date}/${departureDate.date}`;

const configuredFields = ({ options }: AppPortalSite) =>
  options.bookingFields as SingleBookingFieldType[];

/** The state of the form, which outlives the view. */
export const createBookingStore = ({
  house,
  portalSite,
  booking
}: Pick<BookingFormProps, 'house' | 'portalSite' | 'booking'>): FormStore =>
  createFormStore({
    house,
    bookingFields: configuredFields(portalSite).map(normalizeBookingField),
    arrivalDate: booking.arrivalDate!,
    departureDate: booking.departureDate!,
    persons: booking.persons
  });

/** Lets the content lay out as if the slot was not there. */
const slot = (): HTMLElement => el('div', { style: 'display: contents;' });

/** Shows or hides an element, by adding it to its slot or taking it out. */
function toggle(place: HTMLElement, node: HTMLElement, shown: boolean): void {
  if (shown && node.parentNode !== place) place.append(node);
  else if (!shown) node.remove();
}

function setText(node: Node, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function actionButton(
  className: string,
  onClick: () => void,
  ...content: (Node | string)[]
): HTMLButtonElement {
  const button = el('button', { type: 'button', class: className }, ...content);
  button.addEventListener('click', onClick);
  return button;
}

/** The booking form: the stay, the guest's details and the summary. */
export function mountBookingForm(
  container: HTMLElement,
  initial: BookingFormProps
): PlainView<BookingFormProps> {
  const cleanups: (() => void)[] = [];
  const destroy = (): void => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
    container.replaceChildren();
  };
  try {
    return { update: buildForm(container, initial, cleanups), destroy };
  } catch (error) {
    // The parts that were there already may be loading.
    destroy();
    throw error;
  }
}

/** Builds the form and returns its update; fills in what undoes it. */
function buildForm(
  container: HTMLElement,
  initial: BookingFormProps,
  cleanups: (() => void)[]
): PlainView<BookingFormProps>['update'] {
  let props = initial;
  let destroyed = false;

  let bookingFields = configuredFields(initial.portalSite).map(
    normalizeBookingField
  );
  const { store } = initial;
  const { session } = store;
  /** On phones the summary is a sheet behind the pinned total. */
  let summaryOpen = false;
  let popover: DatePopover | null = null;
  let errorDialog: HTMLDialogElement | null = null;
  let returnTimer: ReturnType<typeof setTimeout> | undefined;
  let prices: PricesType | null = null;
  /** The stay the summary last had an answer for: a price or an error. */
  let pricedStay = '';
  let articleLines: BookingArticleLine[] = [];
  let incompleteArticles: string[] = [];

  /** The form still shows the price and the extras of the previous dates. */
  const awaitingPrice = (): boolean =>
    props.outdated || pricedStay !== stayKey(store.getState().values);

  let updating = false;
  let outOfDate = false;
  /**
   * Makes a change and brings the form in line with it. Changes made by the
   * parts meanwhile are taken along, so that the summary asks for one price.
   */
  function apply(change: () => void = () => undefined): void {
    if (destroyed) return;
    if (updating) {
      change();
      outOfDate = true;
      return;
    }
    updating = true;
    try {
      change();
      do {
        outOfDate = false;
        syncForm();
        if (!outOfDate) summary.update(summaryProps());
      } while (outOfDate);
    } finally {
      updating = false;
    }
  }

  cleanups.push(() => {
    destroyed = true;
    clearTimeout(returnTimer);
    closeDates();
  });

  // --- The dates ---

  function popoverProps(): DatePopoverProps {
    const { house, config, booking, portalSite, dispatch } = props;
    const months = Math.min(
      2,
      Math.max(1, portalSite.bookingFormConfiguration.show_months_amount || 2)
    );
    return {
      house,
      numberOfMonths: months,
      numberOfMonthsInARow: months,
      config,
      booking,
      onClose: closeDates,
      onApply: (arrivalDate, departureDate) =>
        dispatch({ type: 'set_dates', arrivalDate, departureDate })
    };
  }

  function closeDates(): void {
    popover?.destroy();
    popover = null;
  }

  // A pitch is only known to be free for the dates picked on the map, so other
  // dates are picked there too. That closes the form, so ask first.
  function openDates(): void {
    // What is being booked, or has been, is for the dates as they are.
    if (session.isSending() || session.booked()) return;
    if (!props.pitch) {
      popover ??= mountDatePopover(popoverSlot, popoverProps());
    } else if (
      !store.isEdited() ||
      window.confirm(t('change_dates_loses_details'))
    ) {
      goBack();
    }
  }

  // Once the stay is booked nobody can choose it again, so it is cleared.
  function goBack(): void {
    props.dispatch({ type: session.booked() ? 'reset' : 'return' });
  }

  // --- Booking ---

  function openDialog(
    content: HTMLElement,
    onClose?: () => void
  ): HTMLDialogElement {
    const dialog = createDialog({ content, onClose });
    dialogSlot.append(dialog);
    // The site may have taken the portal off the page meanwhile.
    if (dialog.isConnected) dialog.showModal();
    return dialog;
  }

  function closeError(): void {
    // Leaves the errors at their fields: the dialog does not name the fields.
    errorDialog?.remove();
    errorDialog = null;
  }

  async function submit(): Promise<void> {
    // Once booked, the form cannot be sent again.
    if (session.isSending() || session.booked() || awaitingPrice()) return;
    // The summary sheet would cover whatever the guest has to solve.
    closeSummary();
    const { config, pitch, portalSite } = props;
    const { apiUrl, locale, portalCode, objectCode } = config;

    const invalidFields = Object.keys(store.validate());
    if (invalidFields.length > 0) {
      trackFormError(
        { house_code: objectCode, portal_code: portalCode, locale },
        invalidFields
      );
      formElement
        .querySelector('.form-content .error-message')
        ?.scrollIntoView?.({ block: 'center' });
      return;
    }
    // Booking without an article the guest added would be a surprise.
    if (incompleteArticles.length > 0) {
      extras.refuse({ by: 'incomplete' });
      return;
    }

    closeError();
    closeDates();
    apply(() => {
      session.startSending();
      store.setServerErrors({});
    });
    let result: CreateBookingResponse | BookingFailure;
    try {
      result = await submitBooking({
        apiUrl,
        locale,
        payload: buildBookingPayload({
          values: {
            ...store.getState().values,
            // Dropped from the payload on single-currency portals.
            currency: props.currency ?? ''
          },
          objectCode,
          portalCode,
          locale,
          sessionIdentifier: getSessionIdentifier(),
          articles: articleLines,
          instanceId: pitch?.instanceId,
          bookingFields
        })
      });
    } catch (error) {
      result = unexpectedFailure(error);
    }
    const page =
      'refusal' in result
        ? null
        : pageAfterBooking(result, portalSite.bookingFormConfiguration, locale);
    // Also when the guest left the form: the booking is there to be paid.
    if (page) redirectTo(page);
    // This view may have been replaced, so whichever follows now shows it.
    session.finish({ result, redirecting: !!page });
  }

  function showOutcome(outcome: Outcome): void {
    const { result } = outcome;
    apply();
    if (!('refusal' in result)) {
      showBooked(outcome);
      return;
    }
    if (result.refusal) extras.refuse(result.refusal);
    if (result.fieldErrors) store.setServerErrors(result.fieldErrors);
    if (result.error) {
      errorDialog = openDialog(createApiError(result.error), closeError);
    }
  }

  function showBooked({ redirecting }: Outcome): void {
    openDialog(createSuccessMessage(!!props.pitch));
    if (!redirecting) returnTimer = setTimeout(goBack, RETURN_AFTER);
  }

  // --- The elements ---

  const dialogSlot = slot();
  const busySlot = slot();
  const busy = el('div', { class: 'return-message' }, 'Creating booking...');

  const back = actionButton('return-link bu-link-button', goBack);
  const pitchSlot = slot();
  const pitchName = el('h2', { class: 'bu-booking-pitch' });
  const stripSlot = slot();
  const popoverSlot = slot();
  const problemSlot = slot();
  const problemNotice = el('p', { class: 'bu-notice', role: 'alert' });

  const personsSlot = slot();
  const personsReduced = el('p', {
    class: 'bu-notice persons-reduced',
    role: 'status'
  });
  const guestsSlot = slot();
  const tooManySlot = slot();
  const tooMany = el('div', {
    class: 'error-message bu-error-message persons'
  });
  const discountSlot = slot();
  const insurancesSlot = slot();
  const costsSlot = slot();
  const extrasSlot = slot();
  const fieldsSlot = slot();

  const summarySlot = slot();
  const termsText = document.createTextNode('');
  const termsFrame = el('iframe', {
    width: '100%',
    height: '100%',
    title: 'Terms'
  });
  const optionSlot = slot();
  const optionIsFree = el('span', {}, ', ', t('option_is_free'));
  const insuranceSlot = slot();
  const insuranceCard = el(
    'div',
    { class: 'terms' },
    t('comply_insurance_card')
  );
  const submitButtons = ['bu-calendar-button', 'bu-form-bar-submit'].map(
    (className) => el('button', { class: className, type: 'submit' })
  );
  const [submitButton, barSubmitButton] = submitButtons;

  const setSummaryOpen = (open: boolean) => (): void =>
    apply(() => {
      summaryOpen = open;
    });
  const closeSummary = setSummaryOpen(false);
  const closeSheet = actionButton(
    'bu-sheet-close',
    closeSummary,
    closeIcon(18)
  );
  closeSheet.setAttribute('aria-label', t('close'));
  const sheet = el(
    'div',
    { class: 'form-sum bup-16' },
    el(
      'div',
      { class: 'bu-sheet-head' },
      el('span', { class: 'bu-sheet-title' }, t('your_booking')),
      closeSheet
    ),
    summarySlot,
    el(
      'div',
      { class: 'terms' },
      termsText,
      ' ',
      createModal({
        trigger: t('terms'),
        content: el('div', { style: 'width: 90vh; height: 90vh;' }, termsFrame)
      }),
      optionSlot
    ),
    insuranceSlot,
    submitButton
  );
  const backdropSlot = slot();
  const backdrop = actionButton('bu-form-backdrop', closeSummary);
  backdrop.setAttribute('aria-label', t('close'));

  const amount = el('span', { class: 'bu-form-bar-amount' });
  const barTotal = actionButton(
    'bu-form-bar-total',
    setSummaryOpen(true),
    amount,
    el('span', { class: 'bu-form-bar-hint' }, t('view_breakdown'))
  );

  const formElement = el(
    'form',
    { class: 'form bu-booking' },
    busySlot,
    dialogSlot,
    el(
      'div',
      { class: 'bu-booking-head' },
      back,
      pitchSlot,
      stripSlot,
      popoverSlot,
      problemSlot
    ),
    el(
      'div',
      { class: 'bu-booking-body' },
      el(
        'div',
        { class: 'form-content' },
        el(
          'div',
          { class: 'form-section bup-16' },
          el('h2', {}, t('stay_details')),
          personsSlot,
          guestsSlot,
          tooManySlot
        ),
        discountSlot,
        insurancesSlot,
        costsSlot,
        extrasSlot,
        fieldsSlot
      ),
      sheet,
      backdropSlot
    ),
    // phones: the total pinned at the bottom opens the summary sheet
    el('div', { class: 'bu-form-bar' }, barTotal, barSubmitButton)
  );
  formElement.addEventListener('submit', (event) => {
    event.preventDefault();
    void submit();
  });
  // The browser points at a field it rejects, which the sheet would cover.
  formElement.addEventListener('invalid', closeSummary, true);
  container.replaceChildren(formElement);

  // --- The parts of the form ---

  const guestsProps = () => ({
    house: props.house,
    configuration: props.portalSite.bookingFormConfiguration,
    form: store.getState()
  });
  const discountProps = () => ({
    house: props.house,
    showDiscountCode:
      props.portalSite.bookingFormConfiguration.show_discount_code,
    request: {
      apiUrl: props.config.apiUrl,
      locale: props.config.locale,
      portalCode: props.config.portalCode,
      objectCode: props.house.code,
      currency: props.currency
    },
    form: store.getState()
  });
  const insurancesProps = () => ({
    house: props.house,
    locale: props.config.locale,
    form: store.getState()
  });
  const costsProps = () => ({
    costs: props.house.booking_price!.optional_house_costs,
    currency: props.house.booking_price!.currency ?? 'EUR',
    form: store.getState()
  });
  const extrasProps = () => {
    const { arrivalDate, departureDate } = store.getState().values;
    return {
      articles: billableArticles(props.house.articles),
      config: props.config,
      objectCode: props.config.objectCode,
      arrival: arrivalDate.date,
      departure: departureDate.date,
      currency: props.currency,
      memory: session.extras,
      onChange: changeArticles
    };
  };
  const fieldsProps = () => ({
    bookingFields,
    portalSite: props.portalSite,
    form: store.getState()
  });
  const summaryProps = () => ({
    form: store.getState(),
    house: props.house,
    config: props.config,
    currency: props.currency,
    articles: articleLines,
    onChangeDates: openDates,
    onPrices: (answer: PricesType | null) =>
      apply(() => {
        prices = answer;
        pricedStay = stayKey(store.getState().values);
      }),
    onRefused: (lines: RefusedLine[]) => extras.refuse({ by: 'price', lines })
  });

  function changeArticles(
    lines: BookingArticleLine[],
    incomplete: string[]
  ): void {
    incompleteArticles = incomplete;
    if (lines.length + incomplete.length > 0) store.markEdited();
    // Keep the identity when nothing changed, so the price is not refetched.
    // An equal line that is another object is another line of the guest.
    if (
      articleLines.length === lines.length &&
      articleLines.every((line, index) => line === lines[index])
    ) {
      return;
    }
    apply(() => {
      articleLines = lines;
    });
  }

  const whenStripChanged = whenChanged();
  const whenPopoverChanged = whenChanged();

  function syncForm(): void {
    const { house, booking, config, pitch, portalSite, dispatch } = props;
    const { values, errors } = store.getState();
    const { arrivalDate, departureDate } = booking;

    toggle(busySlot, busy, session.isSending());
    setText(back, t(pitch ? 'return_to_map' : 'return_to_calendar'));
    setText(pitchName, pitch?.name ?? '');
    toggle(pitchSlot, pitchName, !!pitch);
    whenStripChanged(
      [house.house_type, arrivalDate, departureDate, values.persons],
      () =>
        stripSlot.replaceChildren(
          createDateStrip(
            house.house_type,
            booking,
            values.persons,
            openDates
          ) ?? ''
        )
    );
    whenPopoverChanged(
      [house, portalSite, ...Object.values(config), dispatch],
      () => popover?.update(popoverProps())
    );

    setText(problemNotice, props.problem ?? '');
    toggle(problemSlot, problemNotice, !!props.problem);
    setText(
      personsReduced,
      t('persons_reduced_to_max', { count: house.persons })
    );
    toggle(personsSlot, personsReduced, booking.persons > house.persons);
    guests.update(guestsProps());
    setText(tooMany, errors.max_persons ?? '');
    toggle(tooManySlot, tooMany, !!errors.max_persons);
    discount.update(discountProps());
    insurances.update(insurancesProps());
    costs.update(costsProps());
    extras.update(extrasProps());
    fields.update(fieldsProps());

    setText(termsText, portalSite.form_submit_text ?? '');
    if (termsFrame.getAttribute('src') !== house.rental_terms) {
      if (house.rental_terms)
        termsFrame.setAttribute('src', house.rental_terms);
      else termsFrame.removeAttribute('src');
    }
    toggle(optionSlot, optionIsFree, !!house.allow_option);
    toggle(
      insuranceSlot,
      insuranceCard,
      [1, 2].includes(Number(values.cancel_insurance))
    );

    const waiting = awaitingPrice();
    submitButtons.forEach((button) => {
      // A portal without its own button text still gets a readable CTA.
      setText(button, portalSite.form_submit_button_text || t('book'));
      button.disabled = session.isSending() || !!session.booked() || waiting;
    });
    setText(
      amount,
      prices && !waiting
        ? formatNumber(prices.total_costs.sub_total, {
            style: 'currency',
            currency: prices.currency
          })
        : '—'
    );
    sheet.classList.toggle('bu-open', summaryOpen);
    toggle(backdropSlot, backdrop, summaryOpen);
    barTotal.setAttribute('aria-expanded', String(summaryOpen));
  }

  // Nothing is drawn before every part is there.
  updating = true;
  const part = <V extends { destroy: () => void }>(view: V): V => {
    cleanups.push(() => view.destroy());
    return view;
  };
  const guests = part(mountGuests(guestsSlot, guestsProps()));
  const discount = part(mountDiscount(discountSlot, discountProps()));
  const insurances = part(mountInsurances(insurancesSlot, insurancesProps()));
  const costs = part(mountOptionalCosts(costsSlot, costsProps()));
  const extras = part(mountArticleExtras(extrasSlot, extrasProps()));
  const fields = part(mountBookingFields(fieldsSlot, fieldsProps()));
  const summary = part(mountBookingSummary(summarySlot, summaryProps()));
  updating = false;
  cleanups.push(store.subscribe(() => apply()));
  cleanups.push(session.follow(showOutcome));
  apply();
  const booked = session.booked();
  if (booked) showBooked(booked);

  return (next) => {
    const { portalSite } = props;
    props = next;
    apply(() => {
      if (configuredFields(next.portalSite) !== configuredFields(portalSite))
        bookingFields = configuredFields(next.portalSite).map(
          normalizeBookingField
        );
      // Dates changed from the popover flow into the values the summary and
      // the payload are built from.
      const { arrivalDate, departureDate } = next.booking;
      if (arrivalDate && departureDate) {
        store.setDates(arrivalDate, departureDate);
      }
      // Other dates come with another price and maybe other extras.
      store.setSubject({ house: next.house, bookingFields });
    });
  };
}
