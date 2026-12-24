import React, {
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { t } from '../../intl';
import {
  createBooking,
  CreateBookingError,
  CreateBookingResponse
} from '../../_lib/create_booking';
import { buildBookingPayload } from '../../_lib/booking_payload';
import { redirectTo } from '../../_lib/navigation';
import { getSessionIdentifier, isToken, TrackEvent } from '../../_lib/Tracking';
import { ApiError } from '../Error';
import Modal from '../Modal';
import { AppContext } from '../AppContext';
import { useCurrency } from '../CurrencyContext';
import {
  CalendarContext,
  CalendarContextDispatch
} from './CalendarParts/CalendarContext';
import Summary from './Summary';
import { PricesType } from './Summary/cost_types';
import DateStrip from './DateStrip';
import DatePopover from './DatePopover';
import { PitchContext } from './PitchContext';
import Close from '../icons/Close.svg';
import { formatNumber } from '../../intl';
import { BookingType } from './calender_types';
import { Insurances } from './formParts/insurances';
import Discount from './formParts/discount';
import SuccessMessage from './formParts/SuccessMessage';
import OptionalBookingFields from './formParts/OptionalBookingFields';
import { normalizeBookingField } from './formParts/BookingHelpers';
import type { BookingFormErrors } from './formParts/formState';
import { createFormStore } from './formParts/formStore';
import { useFormStore } from './formParts/useFormStore';
import OptionalCosts from './formParts/OptionalCosts';
import Guests from './formParts/Guests';
import { PossibleValues, SingleBookingFieldType } from './formParts/form_types';
import { HouseType } from '../../types';
import type { AppPortalSite } from '../loadPortalSite';
import ArticleExtras, { type Refusal } from './formParts/ArticleExtras';
import {
  billableArticles,
  type BookingArticleLine,
  type RefusedLine
} from '../../_lib/article_extras';

interface Props {
  house: HouseType;
  /** The house was fetched for other dates; the right one is on its way. */
  outdated?: boolean;
  PortalSite: AppPortalSite;
  booking?: BookingType;
}

const stayKey = ({ arrivalDate, departureDate }: PossibleValues): string =>
  `${arrivalDate.date}/${departureDate.date}`;

function FormCreator({
  house,
  outdated = false,
  PortalSite
}: Props): JSX.Element {
  const { persons, arrivalDate, departureDate } = useContext(CalendarContext);
  const { locale, portalCode, objectCode, apiUrl } = useContext(AppContext);
  const { currency: selectedCurrency } = useCurrency();
  const dispatch = useContext(CalendarContextDispatch);
  const pitch = useContext(PitchContext);
  const { options, bookingFormConfiguration } = PortalSite;
  const bookingFields = useMemo(
    () =>
      (options.bookingFields as SingleBookingFieldType[]).map(
        normalizeBookingField
      ),
    [options.bookingFields]
  );
  const bookingPrice = house.booking_price!;
  const optionalCosts = bookingPrice.optional_house_costs;
  const personsReduced = persons > house.persons;

  const [store] = useState(() =>
    createFormStore({
      house,
      bookingFields,
      arrivalDate: arrivalDate!,
      departureDate: departureDate!,
      persons,
      currency: selectedCurrency
    })
  );
  const form = useFormStore(store);
  const { values, errors } = form;
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [error, setError] = useState<Error | null>(null);
  const [data, setData] = useState<CreateBookingResponse | null>(null);
  // The calendar popover under the date strip and, on phones, the summary
  // sheet behind the pinned total.
  const [datesOpen, setDatesOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [prices, setPrices] = useState<PricesType | null>(null);
  // The stay the summary last had an answer for, be it a price or an error.
  const [pricedStay, setPricedStay] = useState('');
  const changePrices = useCallback(
    (answer: PricesType | null) => {
      setPrices(answer);
      setPricedStay(stayKey(store.getState().values));
    },
    [store]
  );
  // Until then the form shows the price and the extras of the previous dates.
  const awaitingPrice = outdated || pricedStay !== stayKey(values);
  const [articleLines, setArticleLines] = useState<BookingArticleLine[]>([]);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const incompleteArticles = useRef<string[]>([]);
  const changeArticles = useCallback(
    (lines: BookingArticleLine[], incomplete: string[]) => {
      incompleteArticles.current = incomplete;
      if (lines.length + incomplete.length > 0) store.markEdited();
      // Keep the identity when nothing changed, so the price is not refetched.
      // An equal line that is another object is another line of the guest.
      setArticleLines((current) =>
        current.length === lines.length &&
        current.every((line, index) => line === lines[index])
          ? current
          : lines
      );
    },
    [store]
  );
  const refuseArticles = useCallback(
    (lines: RefusedLine[]) => setRefusal({ by: 'price', lines }),
    []
  );
  const articles = billableArticles(house.articles);
  // A pitch is only known to be free for the dates picked on the map, so other
  // dates are picked there too. That closes the form, so ask first.
  const openDates = useCallback(() => {
    if (!pitch) setDatesOpen(true);
    else if (
      !store.isEdited() ||
      window.confirm(t('change_dates_loses_details'))
    )
      dispatch({ type: 'return' });
  }, [dispatch, pitch, store]);
  const closeDates = useCallback(() => setDatesOpen(false), []);

  // Dates changed from the popover flow into the values the summary and the
  // payload are built from.
  useLayoutEffect(() => {
    if (arrivalDate && departureDate)
      store.setDates(arrivalDate, departureDate);
  }, [arrivalDate, departureDate, store]);

  // Other dates come with another price and maybe other extras.
  useLayoutEffect(() => {
    store.setSubject({ house, bookingFields });
  }, [house, bookingFields, store]);

  // Leaves the errors at their fields: the dialog does not name the fields.
  const closeError = useCallback(() => setError(null), []);

  const sessionIdentifier = getSessionIdentifier();

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (awaitingPrice) return;

      const where = {
        house_code: objectCode,
        portal_code: portalCode,
        locale
      };
      const trackFormError = (fields: string[]) => {
        TrackEvent({
          ...where,
          interaction_type: 'booking_form_error',
          interaction_info: { fields: fields.filter(isToken) }
        });
      };

      const invalidFields = Object.keys(store.validate());
      if (invalidFields.length > 0) {
        trackFormError(invalidFields);
        return;
      }

      // Booking without an article the guest added would be a surprise.
      if (incompleteArticles.current.length > 0) {
        setRefusal({ by: 'incomplete' });
        return;
      }

      setIsSubmitting(true);
      setError(null);
      store.setServerErrors({});

      try {
        const booking = await createBooking({
          apiUrl,
          locale,
          payload: buildBookingPayload({
            values: store.getState().values,
            objectCode,
            portalCode,
            locale,
            sessionIdentifier,
            articles: articleLines,
            instanceId: pitch?.instanceId,
            bookingFields
          })
        });

        setData(booking);

        const redirect_urls = bookingFormConfiguration.redirect_urls ?? {};
        // The payment page wins over booking.redirect_url and a configured thank-you page.
        const redirectUrl =
          (booking.redirect_to_payment && booking.payment_url) ||
          booking.redirect_url ||
          redirect_urls[locale];
        if (redirectUrl && redirectUrl !== '') {
          redirectTo(redirectUrl);
        } else {
          setTimeout(() => {
            dispatch({
              type: 'return'
            });
          }, 15000);
        }
      } catch (submitError) {
        TrackEvent({
          ...where,
          interaction_type: 'booking_failed',
          interaction_info: {
            error_key:
              submitError instanceof CreateBookingError
                ? `http_${submitError.status}`
                : 'network'
          }
        });
        // Refused articles are explained in their own section, not in a dialog.
        if (
          submitError instanceof CreateBookingError &&
          submitError.refusedArticles.length > 0
        ) {
          setRefusal({ by: 'booking', lines: submitError.refusedArticles });
          return;
        }
        // A clash found while confirming does not name the line.
        if (
          submitError instanceof CreateBookingError &&
          submitError.status === 422 &&
          !submitError.fieldErrors &&
          articleLines.length > 0
        ) {
          setRefusal({ by: 'clash' });
        }
        setError(
          submitError instanceof Error
            ? submitError
            : new Error('The booking could not be created')
        );

        if (
          submitError instanceof CreateBookingError &&
          submitError.fieldErrors
        ) {
          const fieldErrors: BookingFormErrors = {};
          for (const [field, messages] of Object.entries(
            submitError.fieldErrors
          )) {
            fieldErrors[field] = messages.join(' ');
          }
          store.setServerErrors(fieldErrors);
          trackFormError(Object.keys(submitError.fieldErrors));
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      apiUrl,
      articleLines,
      awaitingPrice,
      bookingFields,
      bookingFormConfiguration,
      dispatch,
      locale,
      objectCode,
      pitch,
      portalCode,
      sessionIdentifier,
      store
    ]
  );

  const popoverMonths = Math.min(
    2,
    Math.max(1, bookingFormConfiguration.show_months_amount || 2)
  );
  // A portal without its own button text still gets a readable CTA.
  const submitLabel = PortalSite.form_submit_button_text || t('book');
  const total =
    prices && !awaitingPrice
      ? formatNumber(prices.total_costs.sub_total, {
          style: 'currency',
          currency: prices.currency
        })
      : null;

  const summary = (
    <>
      <Summary
        house={house}
        form={form}
        articles={articleLines}
        onChangeDates={openDates}
        onPrices={changePrices}
        onRefused={refuseArticles}
      />
      <div className="terms">
        {PortalSite.form_submit_text}{' '}
        <Modal buttonText={t('terms')}>
          <div
            style={{
              width: '90vh',
              height: '90vh'
            }}
          >
            <iframe
              src={house.rental_terms ?? undefined}
              width="100%"
              height="100%"
              title="Terms"
            />
          </div>
        </Modal>
        {house.allow_option && (
          <span>
            {', '}
            {t('option_is_free')}
          </span>
        )}
      </div>
      {[1, 2].includes(Number(values.cancel_insurance)) ? (
        <div className="terms">{t('comply_insurance_card')}</div>
      ) : null}
      <button
        className="bu-calendar-button"
        type="submit"
        disabled={isSubmitting || awaitingPrice}
      >
        {submitLabel}
      </button>
    </>
  );

  return (
    <form className="form bu-booking" onSubmit={handleSubmit}>
      {isSubmitting && (
        <div className="return-message">Creating booking...</div>
      )}
      {error && (
        <Modal show={true} onClose={closeError}>
          <ApiError errors={error} />
        </Modal>
      )}
      {data && (
        <Modal show={true}>
          <SuccessMessage />
        </Modal>
      )}

      <div className="bu-booking-head">
        <button
          type="button"
          className="return-link bu-link-button"
          onClick={() => {
            dispatch({
              type: 'return'
            });
          }}
        >
          {t(pitch ? 'return_to_map' : 'return_to_calendar')}
        </button>
        {pitch && <h2 className="bu-booking-pitch">{pitch.name}</h2>}
        <DateStrip
          house={house}
          persons={values.persons}
          onChange={openDates}
        />
        {datesOpen && (
          <DatePopover
            house={house}
            numberOfMonths={popoverMonths}
            numberOfMonthsInARow={popoverMonths}
            onClose={closeDates}
          />
        )}
      </div>

      <div className="bu-booking-body">
        <div className="form-content">
          <div className="form-section bup-16">
            <h2>{t('stay_details')}</h2>
            {personsReduced && (
              <p className="bu-notice persons-reduced" role="status">
                {t('persons_reduced_to_max', { count: house.persons })}
              </p>
            )}
            <Guests
              bookingFormConfiguration={bookingFormConfiguration}
              house={house}
              form={form}
            />

            {errors.max_persons && (
              <div className="error-message bu-error-message persons">
                {errors.max_persons}
              </div>
            )}
          </div>
          <Discount
            house={house}
            bookingFormConfiguration={bookingFormConfiguration}
            form={form}
          />

          <Insurances house={house} form={form} />

          <OptionalCosts
            costs={optionalCosts}
            currency={bookingPrice.currency}
            form={form}
          />

          {articles.length > 0 && (
            <ArticleExtras
              articles={articles}
              arrival={values.arrivalDate.date}
              departure={values.departureDate.date}
              currency={selectedCurrency}
              onChange={changeArticles}
              refusal={refusal}
            />
          )}

          <OptionalBookingFields
            bookingFields={bookingFields}
            PortalSite={PortalSite}
            form={form}
          />
        </div>

        <div className={`form-sum bup-16${summaryOpen ? ' bu-open' : ''}`}>
          <div className="bu-sheet-head">
            <span className="bu-sheet-title">{t('your_booking')}</span>
            <button
              type="button"
              className="bu-sheet-close"
              aria-label={t('close')}
              onClick={() => setSummaryOpen(false)}
            >
              <Close size={18} />
            </button>
          </div>
          {summary}
        </div>
        {summaryOpen && (
          <button
            type="button"
            className="bu-form-backdrop"
            aria-label={t('close')}
            onClick={() => setSummaryOpen(false)}
          />
        )}
      </div>

      {/* phones: the total pinned at the bottom opens the summary sheet */}
      <div className="bu-form-bar">
        <button
          type="button"
          className="bu-form-bar-total"
          aria-expanded={summaryOpen}
          onClick={() => setSummaryOpen(true)}
        >
          <span className="bu-form-bar-amount">{total ?? '—'}</span>
          <span className="bu-form-bar-hint">{t('view_breakdown')}</span>
        </button>
        <button
          className="bu-form-bar-submit"
          type="submit"
          disabled={isSubmitting || awaitingPrice}
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

export default FormCreator;
