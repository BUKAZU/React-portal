/**
 * Integration test: booking form with cancellation insurance
 *
 * This test exercises the full path from calendar → booking form with a house
 * that has cancel_insurance enabled, to verify:
 *   • the insurance section appears in the form
 *   • the date-of-birth field is hidden initially (value = "0" / not chosen)
 *   • the date-of-birth field appears after selecting an insurance type
 */

import { mountCalendarPage } from '../calendarPageView';
import type { MonthsProps } from '../CalendarParts/calendarView';

// The calendar loads the accommodation through the REST detail endpoint.
const mockFetchAccommodationDetail = jest.fn();
jest.mock('../../../_lib/accommodation', () => ({
  ...jest.requireActual('../../../_lib/accommodation'),
  fetchAccommodationDetail: (...args: unknown[]) =>
    mockFetchAccommodationDetail(...args)
}));

const mockFetchPrice = jest.fn();
jest.mock('../../../_lib/price', () => ({
  ...jest.requireActual('../../../_lib/price'),
  fetchPrice: (...args: unknown[]) => mockFetchPrice(...args)
}));

jest.mock('../../../_lib/Tracking', () => ({
  ...jest.requireActual('../../../_lib/Tracking'),
  getSessionIdentifier: jest.fn(() => 'test-session'),
  TrackEvent: jest.fn()
}));

// ---------------------------------------------------------------------------
// Mock RequiredBookingFields → [] so no extra required fields block submit
// ---------------------------------------------------------------------------
jest.mock('../formParts/RequiredBookingFields', () => []);

// ---------------------------------------------------------------------------
// Mock the months with buttons that pick the dates
// ---------------------------------------------------------------------------
jest.mock('../CalendarParts/calendarView', () => ({
  ...jest.requireActual('../CalendarParts/calendarView'),
  mountMonths: (node: HTMLElement, props: MonthsProps) => {
    const day = (date: string, arrival: boolean) => ({
      date,
      arrival,
      departure: !arrival,
      min_nights: 7,
      max_nights: 14,
      special_offer: 0
    });
    const button = (id: string, entry: ReturnType<typeof day>) => {
      const choose = node.ownerDocument.createElement('button');
      choose.dataset.testid = id;
      choose.addEventListener('click', () => props.onDayClick(entry));
      return choose;
    };
    node.dataset.testid = 'mock-calendar';
    node.append(
      button('select-arrival', day('2025-07-01', true)),
      button('select-departure', day('2025-07-08', false))
    );
    return { update: () => undefined, destroy: () => node.replaceChildren() };
  }
}));

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------

const mockBookingFormConfiguration = {
  adultsFromAge: 18,
  babiesAllowed: false,
  babiesTillAge: 2,
  childrenAllowed: false,
  childrenFromAge: 3,
  childrenTillAge: 17,
  languageSelectorVisible: false,
  redirectUrl: '',
  redirectUrlNl: '',
  redirectUrlEn: '',
  redirectUrlDe: '',
  redirectUrlFr: '',
  redirectUrlEs: '',
  redirectUrlIt: '',
  showDiscountCode: false,
  showMonthsAmount: 2,
  showMonthsInARow: 2,
  showMonthsInARowAmount: 2
};

function makeHouseWithInsurance(cancelInsurance: boolean) {
  return {
    id: 1,
    code: 'HOUSE1',
    name: 'Insurance Test House',
    house_type: 'house',
    persons: 6,
    max_nights: 14,
    allow_option: false,
    cancel_insurance: cancelInsurance,
    discounts: '',
    discounts_info: '',
    babies_extra: 0,
    last_minute_days: 0,
    image_url: null,
    damage_insurance: false,
    damage_insurance_required: false,
    travel_insurance: false,
    rental_terms: 'https://example.com/terms',
    booking_price: {
      total_price: 1500,
      optional_house_costs: []
    }
  };
}

const mockPortalSite = {
  id: 'TEST',
  portal_code: 'TEST',
  name: 'Test Portal',
  options: {
    bookingFields: [],
    bookingForm: {},
    filtersForm: {},
    searchFields: []
  },
  colorsConfiguration: {},
  bookingFormConfiguration: mockBookingFormConfiguration,
  booking_fields: [],
  max_persons: 10,
  max_bedrooms: 5,
  max_bathrooms: 3,
  max_weekprice: 5000,
  form_submit_text: 'By booking you agree to our',
  form_submit_button_text: 'Book now'
} as any;

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

let container: HTMLDivElement;
let page: ReturnType<typeof mountCalendarPage> | null = null;
let consoleSpy: jest.SpyInstance;

function setupHouse(house: ReturnType<typeof makeHouseWithInsurance>) {
  // The calendar reads the accommodation from the detail endpoint; the booking
  // form gets the same payload under the price response's accommodation key.
  const { booking_price: _ignoredBookingPrice, ...accommodation } = house;
  mockFetchAccommodationDetail.mockResolvedValue(accommodation);
  mockFetchPrice.mockResolvedValue({
    total_price: 1500,
    currency: 'EUR',
    optional_house_costs: [],
    accommodation
  });
}

function renderApp() {
  page = mountCalendarPage(container, {
    portalSite: mockPortalSite,
    config: {
      locale: 'en',
      portalCode: 'TEST',
      objectCode: 'HOUSE1',
      apiUrl: 'https://api.bukazu.com/graphql'
    },
    currency: {
      currency: undefined,
      setCurrency: () => undefined,
      allowed: ['EUR'],
      multiCurrency: false
    }
  });
}

/** Lets the pending requests settle. */
const flush = () => new Promise((resolve) => setTimeout(resolve));

async function selectDates() {
  // The calendar only appears once the accommodation request resolved.
  await flush();
  (
    container.querySelector('[data-testid="select-arrival"]') as HTMLElement
  ).click();
  (
    container.querySelector('[data-testid="select-departure"]') as HTMLElement
  ).click();
  await flush();
}

async function clickCalculate() {
  (container.querySelector('button.button') as HTMLElement).click();
  await flush();
}

async function navigateToBookingForm() {
  await selectDates();
  await clickCalculate();
}

beforeEach(() => {
  consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  (window as any).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
  jest.clearAllMocks();
});

afterEach(() => {
  consoleSpy.mockRestore();
  page?.destroy();
  page = null;
  container.remove();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Booking form – cancel_insurance disabled on house', () => {
  it('does not render the insurances section when house.cancel_insurance is false', async () => {
    setupHouse(makeHouseWithInsurance(false));
    renderApp();
    await navigateToBookingForm();

    expect(container.querySelector('#insurances')).toBeNull();
  });

  it('renders the booking form without any insurance select', async () => {
    setupHouse(makeHouseWithInsurance(false));
    renderApp();
    await navigateToBookingForm();

    const selects = container.querySelectorAll(
      'select[name="cancel_insurance"]'
    );
    expect(selects).toHaveLength(0);
  });
});

describe('Booking form – cancel_insurance enabled on house', () => {
  it('renders the insurances section when house.cancel_insurance is true', async () => {
    setupHouse(makeHouseWithInsurance(true));
    renderApp();
    await navigateToBookingForm();

    expect(container.querySelector('#insurances')).not.toBeNull();
  });

  it('renders the "Insurances" heading', async () => {
    setupHouse(makeHouseWithInsurance(true));
    renderApp();
    await navigateToBookingForm();

    const heading = container.querySelector('#insurances h2');
    expect(heading?.textContent).toBe('Insurances');
  });

  it('renders None, Standard and Group as chips, None pressed', async () => {
    setupHouse(makeHouseWithInsurance(true));
    renderApp();
    await navigateToBookingForm();

    const chips = container.querySelectorAll('#insurances .bu-chip');
    expect(chips).toHaveLength(3);
    expect(chips[0].getAttribute('aria-pressed')).toBe('true');
    expect(chips[1].getAttribute('aria-pressed')).toBe('false');
    expect(chips[2].textContent).toBe('Group');
    expect(chips[2].getAttribute('aria-pressed')).toBe('false');
  });

  it('does NOT show the date-of-birth field before insurance is chosen', async () => {
    setupHouse(makeHouseWithInsurance(true));
    renderApp();
    await navigateToBookingForm();

    expect(
      container.querySelector('[id="bukazu_form_extra_fields.date_of_birth"]')
    ).toBeNull();
  });

  it('shows the date-of-birth field after pressing Standard', async () => {
    setupHouse(makeHouseWithInsurance(true));
    renderApp();
    await navigateToBookingForm();

    const standard = container.querySelectorAll(
      '#insurances .bu-chip'
    )[1] as HTMLButtonElement;
    standard.click();

    expect(standard.getAttribute('aria-pressed')).toBe('true');
    const dobField = container.querySelector(
      '[id="bukazu_form_extra_fields.date_of_birth"]'
    );
    expect(dobField).not.toBeNull();
    expect(dobField?.querySelector('input')?.name).toBe(
      'extra_fields.date_of_birth'
    );
  });

  it('hides the date-of-birth field after switching back to None', async () => {
    setupHouse(makeHouseWithInsurance(true));
    renderApp();
    await navigateToBookingForm();

    const chips = container.querySelectorAll<HTMLButtonElement>(
      '#insurances .bu-chip'
    );
    chips[1].click();
    expect(
      container.querySelector('[id="bukazu_form_extra_fields.date_of_birth"]')
    ).not.toBeNull();

    chips[0].click();
    expect(
      container.querySelector('[id="bukazu_form_extra_fields.date_of_birth"]')
    ).toBeNull();
  });
});
