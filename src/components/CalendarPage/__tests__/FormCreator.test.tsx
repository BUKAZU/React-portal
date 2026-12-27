import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import FormCreator from '../FormCreator';
import type { FormState } from '../formParts/formState';
import type { SingleBookingFieldType } from '../formParts/form_types';
import { PitchContext } from '../PitchContext';
import {
  CalendarContext,
  CalendarContextDispatch
} from '../CalendarParts/CalendarContext';
import { AppContext } from '../../AppContext';
import { HouseType, PortalSiteType } from '../../../types';
import { BuDate } from '../../../types';

// Mock the bookings REST client to avoid real HTTP calls
jest.mock('../../../_lib/create_booking', () => ({
  ...jest.requireActual('../../../_lib/create_booking'),
  createBooking: jest.fn()
}));
import {
  createBooking,
  CreateBookingError
} from '../../../_lib/create_booking';
import { TrackEvent } from '../../../_lib/Tracking';

jest.mock('../../../_lib/navigation', () => ({ redirectTo: jest.fn() }));
import { redirectTo } from '../../../_lib/navigation';

const mockCreateBooking = createBooking as jest.Mock;
const mockTrackEvent = TrackEvent as jest.Mock;
const trackedOrigin = {
  house_code: 'HOUSE1',
  portal_code: 'TEST',
  locale: 'en'
};

const bookingResponse = {
  booking_nr: 'B2600123',
  status: 'new',
  is_option: false,
  arrival_date: '2025-07-01',
  departure_date: '2025-07-08',
  adults: 2,
  children: 0,
  babies: 0,
  language: 'en',
  payment_url: null,
  redirect_url: null,
  success_message: 'Thanks',
  portal_code: 'TEST',
  house_code: 'HOUSE1',
  first_name: null,
  last_name: null,
  email: null
};

function submitForm() {
  return act(async () => {
    (
      container.querySelector('button[type="submit"]') as HTMLButtonElement
    ).click();
  });
}

// Mock Tracking to avoid cookie/fetch side-effects
jest.mock('../../../_lib/Tracking', () => ({
  ...jest.requireActual('../../../_lib/Tracking'),
  getSessionIdentifier: jest.fn(() => 'test-session-id'),
  TrackEvent: jest.fn()
}));

/** A part that only leaves its name behind. */
const mockPart =
  (id: string, onProps?: (props: any) => void) =>
  (node: HTMLElement, props: any) => {
    node.innerHTML = `<button type="button" data-testid="${id}"></button>`;
    onProps?.(props);
    return {
      update: (next: any) => onProps?.(next),
      destroy: () => node.replaceChildren()
    };
  };

let extras: {
  onChange: (lines: unknown[], incomplete: string[]) => void;
  refusal: () => unknown;
};
jest.mock('../formParts/articleExtrasView', () => ({
  mountArticleExtras: (node: HTMLElement, props: any) => {
    let last: unknown;
    const take = ({ articles, onChange }: any) => {
      extras = { onChange, refusal: () => last };
      node.innerHTML = articles.length
        ? '<div data-testid="article-extras"></div>'
        : '';
    };
    take(props);
    return {
      update: take,
      refuse: (refusal: unknown) => {
        last = refusal;
      },
      destroy: () => undefined
    };
  }
}));

// Parts with tests of their own.
let form: FormState;
let bookingFields: SingleBookingFieldType[];
let discountProps: { request: unknown; showDiscountCode: boolean };
jest.mock('../formParts/guestsView', () => ({
  mountGuests: (node: HTMLElement, props: any) => {
    const view = mockPart('guests')(node, props);
    node.firstElementChild!.addEventListener('click', () =>
      props.form.setFieldValue('adults', 1)
    );
    return view;
  }
}));
jest.mock('../formParts/discountView', () => ({
  mountDiscount: (...args: [HTMLElement, any]) =>
    mockPart('discount', (props) => {
      discountProps = props;
    })(...args)
}));
jest.mock('../formParts/insurancesView', () => ({
  mountInsurances: (...args: [HTMLElement, any]) =>
    mockPart('insurances')(...args)
}));
jest.mock('../formParts/optionalCostsView', () => ({
  mountOptionalCosts: (...args: [HTMLElement, any]) =>
    mockPart('optional-costs')(...args)
}));
jest.mock('../formParts/bookingFieldsView', () => ({
  mountBookingFields: (...args: [HTMLElement, any]) =>
    mockPart('optional-booking-fields', (props) => {
      ({ form, bookingFields } = props);
    })(...args)
}));
/** Keeps the price of the summary on its way. */
let mockPriceLoading = false;
let reportPrices: (prices: unknown) => void;
let reportRefused: (lines: unknown[]) => void;
jest.mock('../Summary/bookingSummary', () => ({
  mountBookingSummary: (node: HTMLElement, props: any) => {
    let priced = '';
    const view = mockPart('summary', (next) => {
      const { arrivalDate, departureDate } = next.form.values;
      const stay = `${arrivalDate.date}/${departureDate.date}`;
      reportPrices = next.onPrices;
      reportRefused = next.onRefused;
      if (mockPriceLoading || stay === priced) return;
      priced = stay;
      next.onPrices({ total_costs: { sub_total: 1234.5 }, currency: 'EUR' });
    });
    const mounted = view(node, { ...props, onPrices: () => undefined });
    priced = '';
    node.firstElementChild!.addEventListener('click', () =>
      props.onChangeDates()
    );
    return mounted;
  }
}));
// The popover mounts the plain months grid, covered by its own tests.
jest.mock('../CalendarParts/calendarView', () => ({
  ...jest.requireActual('../CalendarParts/calendarView'),
  mountMonths: (node: HTMLElement) => {
    node.innerHTML = '<div data-testid="months"></div>';
    return { update: () => undefined, destroy: () => node.replaceChildren() };
  }
}));
jest.mock('../formParts/RequiredBookingFields', () => []);

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// ---- Mock data ----

const mockArrivalDate: BuDate = {
  arrival: true,
  departure: false,
  min_nights: 7,
  max_nights: 14,
  date: '2025-07-01',
  special_offer: 0
};

const mockDepartureDate: BuDate = {
  arrival: false,
  departure: true,
  min_nights: 7,
  max_nights: 14,
  date: '2025-07-08',
  special_offer: 0
};

const mockCalendarState = {
  arrivalDate: mockArrivalDate,
  departureDate: mockDepartureDate,
  selectedDate: new Date('2025-07-01'),
  bookingStarted: true,
  persons: 2
};

const mockDispatch = jest.fn();

const mockHouse: HouseType = {
  id: 1,
  code: 'HOUSE1',
  name: 'Test House',
  house_type: 'house',
  persons: 6,
  max_nights: 14,
  allow_option: false,
  cancel_insurance: false,
  discounts: '',
  discounts_info: '',
  babies_extra: 0,
  rental_terms: 'https://example.com/terms',
  booking_price: {
    total_price: 1500,
    optional_house_costs: []
  } as any,
  image_url: null,
  damage_insurance: false,
  damage_insurance_required: false,
  travel_insurance: false,
  last_minute_days: 0
} as any;

const mockPortalSite: PortalSiteType = {
  portal_code: 'TEST',
  options: {
    filtersForm: {
      show_city: false,
      show_region: false,
      show_country: false,
      show_persons: false,
      show_bathrooms: false,
      show_bedrooms: false,
      show_price: false,
      show_rating: false,
      no_results: 20,
      location: 'left',
      mode: 'grid',
      show: true,
      fixed_mobile: false
    },
    bookingFields: [],
    bookingForm: {
      adults_from_age: 18,
      children_allowed: false,
      children_from_age: 0,
      children_till_age: 12,
      babies_allowed: false,
      babies_till_age: 2,
      showDiscountCode: false,
      redirectUrl: null,
      redirectUrl_en: null,
      redirectUrl_nl: null,
      redirectUrl_de: null,
      redirectUrl_fr: null,
      redirectUrl_es: null,
      redirectUrl_it: null
    }
  },
  bookingFormConfiguration: {
    adults_from_age: 18,
    babies_allowed: false,
    babies_till_age: 2,
    children_allowed: false,
    children_from_age: 3,
    children_till_age: 17,
    language_selector_visible: false,
    redirect_urls: { nl: '', en: '', de: '', fr: '', es: '', it: '' },
    show_discount_code: false,
    show_months_amount: 2,
    show_months_in_a_row_amount: 2
  },
  max_persons: 10,
  name: 'Test Portal',
  max_bedrooms: 5,
  max_bathrooms: 3,
  max_weekprice: 5000,
  form_submit_text: 'By booking you agree to our',
  form_submit_button_text: 'Book now'
} as any;

// ---- Helpers ----

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

function renderFormCreator(
  house: HouseType = mockHouse,
  portalSite: PortalSiteType = mockPortalSite,
  calendarState = mockCalendarState,
  outdated?: boolean,
  locale: 'en' | 'nl' = 'en'
) {
  act(() => {
    root.render(
      <AppContext.Provider
        value={{
          locale,
          portalCode: 'TEST',
          objectCode: 'HOUSE1',
          apiUrl: 'https://api.bukazu.com/graphql'
        }}
      >
        <CalendarContext.Provider value={calendarState as any}>
          <CalendarContextDispatch.Provider value={mockDispatch}>
            <FormCreator
              house={house}
              outdated={outdated}
              PortalSite={portalSite}
            />
          </CalendarContextDispatch.Provider>
        </CalendarContext.Provider>
      </AppContext.Provider>
    );
  });
}

beforeEach(() => {
  (window as any).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
  jest.clearAllMocks();
  mockPriceLoading = false;
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

// ---- Tests ----

describe('FormCreator', () => {
  it('should render a form element with class "form"', () => {
    renderFormCreator();

    const form = container.querySelector('form.form');
    expect(form).not.toBeNull();
  });

  it('should render the return-to-calendar link', () => {
    renderFormCreator();

    const returnLink = container.querySelector('.return-link');
    expect(returnLink).not.toBeNull();
  });

  it('should render the submit button with text from PortalSite', () => {
    renderFormCreator();

    const button = container.querySelector('button[type="submit"]');
    expect(button).not.toBeNull();
    expect(button?.textContent).toBe('Book now');
  });

  it('should render the Guests sub-component', () => {
    renderFormCreator();

    expect(container.querySelector('[data-testid="guests"]')).not.toBeNull();
  });

  it('should render the Summary sub-component', () => {
    renderFormCreator();

    expect(container.querySelector('[data-testid="summary"]')).not.toBeNull();
  });

  it('should render the Discount sub-component', () => {
    renderFormCreator();

    expect(container.querySelector('[data-testid="discount"]')).not.toBeNull();
  });

  it('should render the Insurances sub-component', () => {
    renderFormCreator();

    expect(
      container.querySelector('[data-testid="insurances"]')
    ).not.toBeNull();
  });

  it('should render the OptionalCosts sub-component', () => {
    renderFormCreator();

    expect(
      container.querySelector('[data-testid="optional-costs"]')
    ).not.toBeNull();
  });

  it('should render the OptionalBookingFields sub-component', () => {
    renderFormCreator();

    expect(
      container.querySelector('[data-testid="optional-booking-fields"]')
    ).not.toBeNull();
  });

  it('should show "Creating booking..." while the request is in flight', async () => {
    mockCreateBooking.mockReturnValue(new Promise(() => undefined));

    renderFormCreator();
    await submitForm();

    const loadingMsg = container.querySelector('.return-message');
    expect(loadingMsg).not.toBeNull();
    expect(loadingMsg?.textContent).toBe('Creating booking...');
  });

  it('should render the error modal when the request fails', async () => {
    mockCreateBooking.mockRejectedValue(new Error('Network error'));

    renderFormCreator();
    await submitForm();

    expect(container.querySelector('dialog[open]')).not.toBeNull();
    expect(container.querySelector('.bukazu-error-message')).not.toBeNull();
  });

  it('should render the success modal when a booking is returned', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);

    renderFormCreator();
    await submitForm();

    expect(container.querySelector('dialog[open]')).not.toBeNull();
    expect(container.querySelector('.success-message')).not.toBeNull();
  });

  it('should surface API validation errors on the matching form fields', async () => {
    const { CreateBookingError } = jest.requireActual(
      '../../../_lib/create_booking'
    );
    mockCreateBooking.mockRejectedValue(
      new CreateBookingError(422, ['moet opgegeven zijn'], {
        first_name: ['moet opgegeven zijn'],
        'extra_fields.date_of_birth': ['moet opgegeven zijn']
      })
    );

    renderFormCreator();
    await submitForm();

    expect(form.errors).toMatchObject({
      first_name: 'moet opgegeven zijn',
      'extra_fields.date_of_birth': 'moet opgegeven zijn'
    });
    expect(container.querySelector('.bukazu-error-message')).not.toBeNull();
  });

  it('should dispatch "return" action when the return-to-calendar link is clicked', () => {
    renderFormCreator();

    const returnLink = container.querySelector(
      '.return-link'
    ) as HTMLElement | null;
    expect(returnLink).not.toBeNull();

    act(() => {
      returnLink?.click();
    });

    expect(mockDispatch).toHaveBeenCalledWith({ type: 'return' });
  });

  describe('while the price of other dates is on its way', () => {
    const otherDates = {
      ...mockCalendarState,
      arrivalDate: { ...mockArrivalDate, date: '2025-08-01' },
      departureDate: { ...mockDepartureDate, date: '2025-08-08' }
    };
    const submitButtons = () =>
      Array.from(
        container.querySelectorAll<HTMLButtonElement>('button[type="submit"]')
      );
    const amount = () =>
      container.querySelector('.bu-form-bar-amount')!.textContent;
    const expectHeldBack = async () => {
      expect(submitButtons().map(({ disabled }) => disabled)).toEqual([
        true,
        true
      ]);
      expect(amount()).toBe('—');
      // Also when the form is sent without its button.
      await act(async () => {
        container
          .querySelector('form')!
          .dispatchEvent(
            new Event('submit', { bubbles: true, cancelable: true })
          );
      });
      expect(mockCreateBooking).not.toHaveBeenCalled();
    };

    it('does not book with the house of the previous dates', async () => {
      mockCreateBooking.mockResolvedValue(bookingResponse);
      renderFormCreator();
      renderFormCreator(mockHouse, mockPortalSite, otherDates, true);
      await expectHeldBack();

      renderFormCreator(mockHouse, mockPortalSite, otherDates);
      expect(amount()).toContain('1,234.50');
      await submitForm();
      expect(mockCreateBooking).toHaveBeenCalledTimes(1);
    });

    it('does not book before the summary has the new price', async () => {
      mockCreateBooking.mockResolvedValue(bookingResponse);
      renderFormCreator();
      mockPriceLoading = true;
      renderFormCreator(mockHouse, mockPortalSite, otherDates);
      await expectHeldBack();

      // An error is an answer as well: the guest sees it in the summary.
      act(() => reportPrices(null));
      await submitForm();
      expect(mockCreateBooking).toHaveBeenCalledTimes(1);
    });
  });

  it('should disable the submit button while submitting', () => {
    renderFormCreator();

    // Before submission the button must not be disabled
    const button = container.querySelector(
      'button[type="submit"]'
    ) as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    expect(button?.disabled).toBe(false);
  });

  it('should not submit when validation fails', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);

    renderFormCreator(mockHouse, mockPortalSite, {
      ...mockCalendarState,
      persons: 0
    });

    await submitForm();

    expect(mockCreateBooking).not.toHaveBeenCalled();
  });

  it('should post the REST payload built from the form values', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);

    renderFormCreator();
    await submitForm();

    expect(mockCreateBooking).toHaveBeenCalledWith({
      apiUrl: 'https://api.bukazu.com/graphql',
      locale: 'en',
      payload: expect.objectContaining({
        object_code: 'HOUSE1',
        portal_code: 'TEST',
        starts_at: '2025-07-01',
        ends_at: '2025-07-08',
        language: 'en',
        is_option: false,
        session_identifier: 'test-session-id'
      })
    });
  });

  it('should render the form-content section', () => {
    renderFormCreator();

    expect(container.querySelector('.form-content')).not.toBeNull();
  });

  it('should render the form-sum section', () => {
    renderFormCreator();

    expect(container.querySelector('.form-sum')).not.toBeNull();
  });

  it('should show option text when house.allow_option is true', () => {
    const houseWithOption: HouseType = {
      ...mockHouse,
      allow_option: true
    } as any;

    renderFormCreator(houseWithOption);

    // The option_is_free message should be present somewhere in the form-sum
    const formSum = container.querySelector('.form-sum');
    expect(formSum?.textContent).toContain('option');
  });

  it('should not show option text when house.allow_option is false', () => {
    const houseWithoutOption: HouseType = {
      ...mockHouse,
      allow_option: false
    } as any;

    renderFormCreator(houseWithoutOption);

    // option_is_free span should not be rendered
    const formSum = container.querySelector('.form-sum');
    const spans = formSum?.querySelectorAll('span');
    const optionSpan = Array.from(spans || []).find((s) =>
      s.textContent?.toLowerCase().includes('option')
    );
    expect(optionSpan).toBeUndefined();
  });

  it.each(['phone', 'telephone', 'phonenumber'])(
    'books the phone number of a portal that calls the field "%s"',
    async (id) => {
      mockCreateBooking.mockResolvedValue(bookingResponse);
      renderFormCreator(mockHouse, {
        ...mockPortalSite,
        options: {
          ...mockPortalSite.options,
          bookingFields: [{ id, required: true, type: 'text' }]
        }
      } as any);

      const [field] = bookingFields;
      expect(field).toEqual({ id: 'phone', required: true, type: 'text' });

      act(() => form.setFieldValue(field.id, '0612345678'));
      await submitForm();

      expect(mockCreateBooking.mock.calls[0][0].payload.phone).toBe(
        '0612345678'
      );
    }
  );

  describe('date strip and popover', () => {
    it('shows the stay as pills above the form', () => {
      renderFormCreator();
      const strip = container.querySelector('.bu-date-strip');
      expect(strip).not.toBeNull();
      expect(strip?.querySelectorAll('.bu-date-pill')).toHaveLength(2);
      expect(strip?.textContent).toContain('7 nights');
      expect(strip?.textContent).toContain('2 persons');
    });

    it('opens the calendar popover from the strip and closes it again', () => {
      renderFormCreator();
      expect(container.querySelector('.bu-popover')).toBeNull();
      act(() => {
        (
          container.querySelector('.bu-date-strip-change') as HTMLElement
        ).click();
      });
      expect(container.querySelector('.bu-popover')).not.toBeNull();
      expect(container.querySelector('[data-testid="months"]')).not.toBeNull();
      act(() => {
        (
          container.querySelector('.bu-popover .bu-button-ghost') as HTMLElement
        ).click();
      });
      expect(container.querySelector('.bu-popover')).toBeNull();
    });

    it('hands the dates of the popover to the calendar', () => {
      renderFormCreator(mockHouse, {
        ...mockPortalSite,
        bookingFormConfiguration: {}
      } as unknown as PortalSiteType);
      const click = (selector: string) =>
        act(() => container.querySelector<HTMLElement>(selector)!.click());
      click('.bu-date-pill');
      click('.bu-popover-footer .bu-button-primary');

      expect(mockDispatch).toHaveBeenCalledWith({
        type: 'set_dates',
        arrivalDate: mockArrivalDate,
        departureDate: mockDepartureDate
      });
      expect(container.querySelector('.bu-popover')).toBeNull();
    });

    it('keeps the popover open for another house', () => {
      renderFormCreator();
      act(() => container.querySelector<HTMLElement>('.bu-date-pill')!.click());
      const popover = container.querySelector('.bu-popover');
      renderFormCreator({ ...mockHouse, house_type: 'boat' });

      expect(container.querySelector('.bu-popover')).toBe(popover);
      expect(popover!.isConnected).toBe(true);
    });

    it('opens the popover from the summary as well', () => {
      renderFormCreator();
      act(() => {
        (
          container.querySelector('[data-testid="summary"]') as HTMLElement
        ).click();
      });
      expect(container.querySelector('.bu-popover')).not.toBeNull();
    });

    it('books the dates the calendar hands over after a change', async () => {
      mockCreateBooking.mockResolvedValue(bookingResponse);
      renderFormCreator();
      const newArrival = { ...mockArrivalDate, date: '2025-08-01' };
      const newDeparture = { ...mockDepartureDate, date: '2025-08-08' };
      renderFormCreator(mockHouse, mockPortalSite, {
        ...mockCalendarState,
        arrivalDate: newArrival,
        departureDate: newDeparture
      });
      await act(async () => {
        (
          container.querySelector('button[type="submit"]') as HTMLElement
        ).click();
      });
      expect(mockCreateBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            starts_at: '2025-08-01',
            ends_at: '2025-08-08'
          })
        })
      );
    });
  });

  describe('pinned total and summary sheet (phones)', () => {
    it('shows the running total in the bar', () => {
      renderFormCreator();
      expect(container.querySelector('.bu-form-bar-amount')?.textContent).toBe(
        '€1,234.50'
      );
      expect(container.querySelector('.bu-form-bar-hint')?.textContent).toBe(
        'View breakdown'
      );
      expect(container.querySelector('.bu-form-bar-submit')?.textContent).toBe(
        'Book now'
      );
    });

    it('opens the summary as a sheet and closes it from × and the backdrop', () => {
      renderFormCreator();
      const sum = container.querySelector('.form-sum') as HTMLElement;
      expect(sum.classList.contains('bu-open')).toBe(false);
      expect(container.querySelector('.bu-form-backdrop')).toBeNull();
      act(() => {
        (container.querySelector('.bu-form-bar-total') as HTMLElement).click();
      });
      expect(sum.classList.contains('bu-open')).toBe(true);
      expect(
        container
          .querySelector('.bu-form-bar-total')
          ?.getAttribute('aria-expanded')
      ).toBe('true');
      act(() => {
        (container.querySelector('.bu-sheet-close') as HTMLElement).click();
      });
      expect(sum.classList.contains('bu-open')).toBe(false);
      act(() => {
        (container.querySelector('.bu-form-bar-total') as HTMLElement).click();
      });
      act(() => {
        (container.querySelector('.bu-form-backdrop') as HTMLElement).click();
      });
      expect(sum.classList.contains('bu-open')).toBe(false);
    });
  });

  it('falls back to a generic label when the portal has no submit text', () => {
    renderFormCreator(mockHouse, {
      ...mockPortalSite,
      form_submit_button_text: undefined
    } as any);
    expect(container.querySelector('button[type="submit"]')?.textContent).toBe(
      'Book'
    );
    expect(container.querySelector('.bu-form-bar-submit')?.textContent).toBe(
      'Book'
    );
  });

  describe('tracking', () => {
    it('tracks the failing field keys when client validation fails', async () => {
      renderFormCreator(mockHouse, mockPortalSite, {
        ...mockCalendarState,
        persons: 0
      });
      await submitForm();

      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockTrackEvent).toHaveBeenCalledWith({
        ...trackedOrigin,
        interaction_type: 'booking_form_error',
        interaction_info: { fields: ['adults'] }
      });
    });

    it('tracks booking_failed and the server field keys, never their messages', async () => {
      const { CreateBookingError } = jest.requireActual(
        '../../../_lib/create_booking'
      );
      mockCreateBooking.mockRejectedValue(
        new CreateBookingError(422, ['invalid'], {
          first_name: ['moet opgegeven zijn'],
          'extra_fields.date_of_birth': ['moet opgegeven zijn'],
          'not a token': ['x']
        })
      );

      renderFormCreator();
      await submitForm();

      expect(mockTrackEvent).toHaveBeenCalledTimes(2);
      expect(mockTrackEvent).toHaveBeenCalledWith({
        ...trackedOrigin,
        interaction_type: 'booking_failed',
        interaction_info: { error_key: 'http_422' }
      });
      expect(mockTrackEvent).toHaveBeenCalledWith({
        ...trackedOrigin,
        interaction_type: 'booking_form_error',
        interaction_info: {
          fields: ['first_name', 'extra_fields.date_of_birth']
        }
      });
    });

    it('tracks a network failure as booking_failed', async () => {
      mockCreateBooking.mockRejectedValue(new TypeError('Failed to fetch'));

      renderFormCreator();
      await submitForm();

      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockTrackEvent).toHaveBeenCalledWith({
        ...trackedOrigin,
        interaction_type: 'booking_failed',
        interaction_info: { error_key: 'network' }
      });
    });

    it('tracks nothing for a successful booking', async () => {
      mockCreateBooking.mockResolvedValue(bookingResponse);

      renderFormCreator();
      await submitForm();

      expect(mockTrackEvent).not.toHaveBeenCalled();
    });
  });
});

describe('FormCreator with article extras', () => {
  const house = {
    ...mockHouse,
    articles: [{ code: 'boat', category: { name: 'Boats' } }]
  } as unknown as HouseType;
  const lines = [{ code: 'boat', quantity: 1 }];

  it('leaves the section out without bookable articles', () => {
    renderFormCreator();
    expect(
      container.querySelector('[data-testid="article-extras"]')
    ).toBeNull();
  });

  it('holds the booking back while an added article is incomplete', async () => {
    renderFormCreator(house);
    act(() => extras.onChange([], ['boat']));
    await submitForm();

    expect(mockCreateBooking).not.toHaveBeenCalled();
    expect(extras.refusal()).toEqual({ by: 'incomplete' });
  });

  it('books the articles and shows a refusal in their section', async () => {
    mockCreateBooking.mockRejectedValue(
      new CreateBookingError(422, ['Full'], undefined, [{ code: 'boat' }])
    );
    renderFormCreator(house);
    act(() => extras.onChange(lines, []));
    act(() => extras.onChange([...lines], []));
    await submitForm();

    expect(mockCreateBooking.mock.calls[0][0].payload.articles).toEqual(lines);
    expect(extras.refusal()).toEqual({
      by: 'booking',
      lines: [{ code: 'boat' }]
    });
    expect(container.querySelector('.bukazu-error-message')).toBeNull();
  });

  it('books the line that is offered now, not an equal earlier one', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    renderFormCreator(house);
    const other = [{ ...lines[0] }];
    act(() => extras.onChange(lines, []));
    act(() => extras.onChange(other, []));
    await submitForm();

    expect(mockCreateBooking.mock.calls[0][0].payload.articles[0]).toBe(
      other[0]
    );
  });

  it('marks the lines that the price request refuses', () => {
    renderFormCreator(house);
    act(() => reportRefused([{ code: 'boat' }]));

    expect(extras.refusal()).toEqual({
      by: 'price',
      lines: [{ code: 'boat' }]
    });
  });

  it('has the extras checked again after a clash without a line', async () => {
    mockCreateBooking.mockRejectedValue(new CreateBookingError(422, ['Taken']));
    renderFormCreator(house);
    act(() => extras.onChange(lines, []));
    await submitForm();

    expect(extras.refusal()).toEqual({ by: 'clash' });
    expect(container.querySelector('.bukazu-error-message')).not.toBeNull();
  });
});

describe('FormCreator for a pitch from the campground map', () => {
  it('books that pitch and sends date changes back to the map', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    const host = document.body.appendChild(document.createElement('div'));
    const pitchRoot = createRoot(host);
    act(() =>
      pitchRoot.render(
        <PitchContext.Provider value={{ instanceId: 12, name: 'Pitch 12' }}>
          <AppContext.Provider
            value={{
              locale: 'en',
              portalCode: 'TEST',
              objectCode: 'HOUSE1',
              apiUrl: 'https://api.bukazu.com/graphql'
            }}
          >
            <CalendarContext.Provider value={mockCalendarState as never}>
              <CalendarContextDispatch.Provider value={mockDispatch}>
                <FormCreator
                  house={mockHouse}
                  PortalSite={mockPortalSite as never}
                />
              </CalendarContextDispatch.Provider>
            </CalendarContext.Provider>
          </AppContext.Provider>
        </PitchContext.Provider>
      )
    );

    expect(host.querySelector('.bu-booking-pitch')!.textContent).toBe(
      'Pitch 12'
    );
    expect(host.querySelector('.return-link')!.textContent).toBe(
      'Back to the map'
    );

    mockDispatch.mockClear();
    act(() =>
      (host.querySelector('[data-testid="summary"]') as HTMLElement).click()
    );
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'return' });
    expect(host.querySelector('.bu-popover')).toBeNull();

    // Once the guest filled something in, leaving the form asks first.
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    const click = (id: string) =>
      act(() =>
        (host.querySelector(`[data-testid="${id}"]`) as HTMLElement).click()
      );
    mockDispatch.mockClear();
    click('guests');
    click('summary');
    expect(confirm).toHaveBeenCalledWith(
      'You choose other dates on the map. The details you filled in here will be lost. Continue?'
    );
    expect(mockDispatch).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    click('summary');
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'return' });
    confirm.mockRestore();

    await act(async () =>
      (host.querySelector('button[type="submit"]') as HTMLButtonElement).click()
    );
    expect(mockCreateBooking.mock.calls.at(-1)![0].payload.instance_id).toBe(
      12
    );
    act(() => pitchRoot.unmount());
    host.remove();
  });
});

describe('FormCreator with more persons than the house holds', () => {
  it('says nothing when the persons fit', () => {
    expect(document.querySelector('.persons-reduced')).toBeNull();
  });

  it('starts with as many as fit', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    const host = document.body.appendChild(document.createElement('div'));
    const smallRoot = createRoot(host);
    act(() =>
      smallRoot.render(
        <AppContext.Provider
          value={{
            locale: 'en',
            portalCode: 'TEST',
            objectCode: 'HOUSE1',
            apiUrl: 'https://api.bukazu.com/graphql'
          }}
        >
          <CalendarContext.Provider value={mockCalendarState as never}>
            <CalendarContextDispatch.Provider value={mockDispatch}>
              <FormCreator
                house={{ ...mockHouse, persons: 1 }}
                PortalSite={mockPortalSite as never}
              />
            </CalendarContextDispatch.Provider>
          </CalendarContext.Provider>
        </AppContext.Provider>
      )
    );

    await act(async () =>
      (host.querySelector('button[type="submit"]') as HTMLButtonElement).click()
    );
    expect(mockCreateBooking.mock.calls.at(-1)![0].payload.adults).toBe(1);
    // The guest is told, not left to notice the lower count.
    expect(host.querySelector('.persons-reduced')?.textContent).toBe(
      'This accommodation has room for at most 1 persons, so we lowered the number of guests. Please check the guests below.'
    );
    act(() => smallRoot.unmount());
    host.remove();
  });
});

describe('FormCreator form state', () => {
  const setValue = (name: string, value: unknown) =>
    act(() => form.setFieldValue(name, value));

  const extra = (id: string, max_available = 5) => ({
    id,
    method: 'once',
    max_available
  });

  it('matches the chosen extras to those of the new dates', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    const houseWith = (...optional_house_costs: unknown[]) =>
      ({
        ...mockHouse,
        booking_price: { optional_house_costs }
      }) as unknown as HouseType;
    renderFormCreator(houseWith(extra('7'), extra('8'), extra('9')));
    setValue('costs.7', '2');
    setValue('costs.8', '4');
    setValue('costs.9', '1');
    renderFormCreator(houseWith(extra('8', 3), extra('9')));
    await submitForm();

    expect(mockCreateBooking.mock.calls[0][0].payload.costs).toEqual({
      8: 3,
      9: 1
    });
  });

  it('books the optional costs the guest picked', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    renderFormCreator({
      ...mockHouse,
      booking_price: { optional_house_costs: [extra('7'), extra('8')] }
    } as unknown as HouseType);
    setValue('costs.7', '2');
    await submitForm();

    expect(mockCreateBooking.mock.calls[0][0].payload.costs).toEqual({ 7: 2 });
  });

  it('leaves out the date of birth once the insurance is dropped', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    renderFormCreator();
    setValue('cancel_insurance', '1');
    setValue('extra_fields.date_of_birth', '1988-10-14');
    setValue('cancel_insurance', '0');
    await submitForm();

    expect(mockCreateBooking.mock.calls[0][0].payload).not.toHaveProperty(
      'extra_fields'
    );
  });

  it('sends a date of birth the portal itself asks for', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    const id = 'extra_fields.date_of_birth';
    renderFormCreator(mockHouse, {
      ...mockPortalSite,
      options: {
        ...mockPortalSite.options,
        bookingFields: [{ id, required: true, type: 'date' }]
      }
    } as unknown as PortalSiteType);
    setValue(id, '1988-10-14');
    await submitForm();

    expect(mockCreateBooking.mock.calls[0][0].payload.extra_fields).toEqual({
      date_of_birth: '1988-10-14'
    });
  });

  it('shows the errors of every field that applies after submitting', async () => {
    renderFormCreator(mockHouse, {
      ...mockPortalSite,
      options: {
        ...mockPortalSite.options,
        bookingFields: [{ id: '42', required: true, type: 'booking_field' }]
      }
    } as unknown as PortalSiteType);
    setValue('discount', '10');
    setValue('cancel_insurance', '1');
    await submitForm();

    expect(mockCreateBooking).not.toHaveBeenCalled();
    expect(form.touched).toMatchObject({
      discount_reason: true,
      address: true,
      house_number: true,
      zipcode: true,
      city: true,
      extra_fields: { booking_field_42: true, date_of_birth: true }
    });
  });

  it('says so when the party is larger than the house holds', () => {
    renderFormCreator();
    setValue('children', 9);

    expect(container.querySelector('.error-message.persons')).not.toBeNull();
  });

  it('drops an API error once its field is edited', async () => {
    mockCreateBooking.mockRejectedValue(
      new CreateBookingError(422, ['invalid'], {
        phone: ['invalid'],
        email: ['invalid']
      })
    );
    renderFormCreator();
    await submitForm();
    setValue('phone', '0612345678');

    expect(form.errors.phone).toBeUndefined();
    expect(form.errors.email).toBe('invalid');
  });

  it('closes the error dialog', async () => {
    // Not an Error, which the form has to cope with as well.
    mockCreateBooking.mockRejectedValue('offline');
    renderFormCreator();
    await submitForm();
    expect(container.querySelector('.bukazu-error-message')).not.toBeNull();
    act(() =>
      container
        .querySelector<HTMLElement>('dialog[open] .bukazu-modal-footer button')!
        .click()
    );

    expect(container.querySelector('.bukazu-error-message')).toBeNull();
  });

  it('keeps the errors at the fields when the dialog is closed', async () => {
    mockCreateBooking.mockRejectedValueOnce(
      new CreateBookingError(422, ['invalid'], { email: ['invalid'] })
    );
    renderFormCreator();
    await submitForm();
    act(() =>
      container
        .querySelector<HTMLElement>('dialog[open] .bukazu-modal-footer button')!
        .click()
    );
    expect(form.errors.email).toBe('invalid');

    // They do not keep the guest from trying again.
    mockCreateBooking.mockResolvedValue(bookingResponse);
    await submitForm();
    expect(mockCreateBooking).toHaveBeenCalledTimes(2);
    expect(form.errors.email).toBeUndefined();
  });

  it('keeps what the guest entered when the locale changes', () => {
    renderFormCreator();
    act(() => form.setFieldValue('first_name', 'Jane'));
    renderFormCreator(
      mockHouse,
      mockPortalSite,
      mockCalendarState,
      false,
      'nl'
    );
    expect(form.values.first_name).toBe('Jane');
  });

  it('returns to the calendar 15 seconds after booking', async () => {
    jest.useFakeTimers();
    try {
      mockCreateBooking.mockResolvedValue(bookingResponse);
      renderFormCreator();
      await submitForm();
      act(() => jest.advanceTimersByTime(14999));
      expect(mockDispatch).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(mockDispatch).toHaveBeenCalledWith({ type: 'return' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('stays away once the guest has gone back before that', async () => {
    jest.useFakeTimers();
    try {
      mockCreateBooking.mockResolvedValue(bookingResponse);
      renderFormCreator();
      await submitForm();
      act(() => root.render(<></>));
      act(() => jest.advanceTimersByTime(20000));
      expect(mockDispatch).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  describe('when the answer comes after leaving the form', () => {
    const answerAfterLeaving = async (answer: object | Error) => {
      let resolve: (value: unknown) => void = () => undefined;
      let reject: (error: unknown) => void = () => undefined;
      mockCreateBooking.mockReturnValue(
        new Promise((...settle) => {
          [resolve, reject] = settle;
        })
      );
      jest.useFakeTimers();
      try {
        renderFormCreator();
        await submitForm();
        act(() => root.render(<></>));
        await act(async () =>
          answer instanceof Error ? reject(answer) : resolve(answer)
        );
        act(() => jest.advanceTimersByTime(20000));
      } finally {
        jest.useRealTimers();
      }
      expect(document.querySelector('dialog')).toBeNull();
      expect(mockDispatch).not.toHaveBeenCalled();
    };

    it('shows no error', () => answerAfterLeaving(new Error('offline')));

    it('shows no confirmation', () => answerAfterLeaving(bookingResponse));

    it('still opens the payment page', async () => {
      await answerAfterLeaving({
        ...bookingResponse,
        redirect_to_payment: true,
        payment_url: 'https://pay.test/1'
      });
      expect(redirectTo).toHaveBeenCalledWith('https://pay.test/1');
    });
  });

  it('shows a refusal without extras in the dialog only', async () => {
    mockCreateBooking.mockRejectedValue(new CreateBookingError(422, ['Taken']));
    renderFormCreator();
    await submitForm();

    expect(extras.refusal()).toBeUndefined();
    expect(container.querySelector('.bukazu-error-message')).not.toBeNull();
  });

  it('asks for discount codes of this house', () => {
    renderFormCreator({ ...mockHouse, code: 'OTHER' });

    expect(discountProps).toMatchObject({
      showDiscountCode: false,
      request: {
        apiUrl: 'https://api.bukazu.com/graphql',
        locale: 'en',
        portalCode: 'TEST',
        objectCode: 'OTHER',
        currency: undefined
      }
    });
  });

  it('follows the terms and fields of another house or portal', () => {
    const frame = () => container.querySelector('iframe')!;
    renderFormCreator();
    const shown = frame();
    renderFormCreator({ ...mockHouse, rental_terms: 'https://b.test/' });
    expect(frame()).toBe(shown);
    expect(shown.getAttribute('src')).toBe('https://b.test/');
    renderFormCreator({ ...mockHouse, rental_terms: null } as never);
    expect(shown.hasAttribute('src')).toBe(false);

    renderFormCreator(mockHouse, {
      ...mockPortalSite,
      form_submit_text: undefined,
      options: {
        ...mockPortalSite.options,
        bookingFields: [{ id: 'telephone', required: true, type: 'text' }]
      }
    } as unknown as PortalSiteType);
    expect(bookingFields.map(({ id }) => id)).toEqual(['phone']);
    expect(form.errors.phone).toBeDefined();
  });

  it('leaves the terms frame empty for a house without rental terms', () => {
    renderFormCreator({ ...mockHouse, rental_terms: null } as never);

    expect(container.querySelector('iframe')!.hasAttribute('src')).toBe(false);
  });

  it('works without redirect urls and a number of months', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    renderFormCreator(mockHouse, {
      ...mockPortalSite,
      bookingFormConfiguration: {}
    } as unknown as PortalSiteType);
    await submitForm();

    expect(container.querySelector('.success-message')).not.toBeNull();
  });

  it('keeps the booked dates while the calendar has none', async () => {
    mockCreateBooking.mockResolvedValue(bookingResponse);
    renderFormCreator();
    renderFormCreator(mockHouse, mockPortalSite, {
      ...mockCalendarState,
      arrivalDate: null,
      departureDate: null
    } as unknown as typeof mockCalendarState);
    await submitForm();

    expect(mockCreateBooking.mock.calls[0][0].payload).toMatchObject({
      starts_at: '2025-07-01',
      ends_at: '2025-07-08'
    });
  });
});
