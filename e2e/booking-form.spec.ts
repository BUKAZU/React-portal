import { test, expect } from '@playwright/test';

/**
 * E2E tests for the Bukazu Portal booking form, using Playwright route
 * interception to control the REST portal API responses.
 *
 * These tests verify booking form interactions that cannot be exercised with
 * unit tests alone (real DOM rendering, real Formik field value propagation,
 * and component interactions through actual browser events).
 *
 * Strategy
 * ---------
 * • Every test intercepts the /portal_api/v1 requests the portal makes and
 *   returns deterministic JSON fixtures.
 * • Three fixture variants are provided:
 *     1. houseWithoutInsurance  – cancel_insurance: false (baseline)
 *     2. houseWithInsurance     – cancel_insurance: true
 *     3. houseWithOptionalCosts – has bookable optional costs
 */

const DETAIL_URL =
  'https://api.bukazu.com/portal_api/v1/accommodations/detail**';
const BOOKINGS_URL =
  'https://api.bukazu.com/portal_api/v1/accommodations/bookings**';

/** Response of POST /portal_api/v1/accommodations/bookings. */
function makeBookingResponse() {
  return {
    booking_nr: 'B2600099',
    status: 'new',
    is_option: false,
    arrival_date: '2025-07-01',
    departure_date: '2025-07-08',
    adults: 2,
    children: 0,
    babies: 0,
    language: 'nl',
    payment_url: null,
    redirect_to_payment: false,
    redirect_url: null,
    success_message: 'Bedankt voor je aanvraag',
    portal_code: 'TEST',
    house_code: 'HOUSE1',
    first_name: 'Jane',
    last_name: 'Doe',
    email: 'jane@example.com'
  };
}

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

function makeHouse(cancelInsurance: boolean, extra: object = {}) {
  return {
    id: 1,
    code: 'HOUSE1',
    name: 'E2E Test House',
    house_type: 'house',
    persons: 6,
    max_nights: 14,
    allow_option: false,
    cancel_insurance: cancelInsurance,
    discounts: '',
    discounts_info: '',
    babies_extra: 0,
    last_minute_days: 0,
    rental_terms: 'https://example.com/terms',
    booking_price: {
      total_price: 1200,
      optional_house_costs: []
    },
    ...extra
  };
}

/**
 * Response of GET /portal_api/v1/accommodations/detail — the flat
 * accommodation payload, without the booking price the fixtures carry for the
 * price endpoint.
 */
function makeAccommodationDetailResponse(house: object) {
  const { booking_price: _ignoredBookingPrice, ...accommodation } = house as {
    booking_price?: unknown;
    [key: string]: unknown;
  };

  return {
    image_url: null,
    damage_insurance: false,
    damage_insurance_required: false,
    travel_insurance: false,
    ...accommodation
  };
}

/**
 * Intercept the REST calls the booking form makes for the duration of a test
 * and serve deterministic fixture responses.
 */
async function interceptApi(
  page: import('@playwright/test').Page,
  house: object
) {
  await page.route(BOOKINGS_URL, async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(makeBookingResponse())
    });
  });

  await page.route(DETAIL_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(makeAccommodationDetailResponse(house))
    });
  });
}

// ---------------------------------------------------------------------------
// Booking form – cancel_insurance disabled
// ---------------------------------------------------------------------------

test.describe('Booking form – no cancel insurance', () => {
  test.beforeEach(async ({ page }) => {
    await interceptApi(page, makeHouse(false));
    await page.goto('/calendar.html');
  });

  test('renders the calendar page heading', async ({ page }) => {
    await expect(page.locator('h1')).toHaveText('Bukazu Test Calendar');
  });

  test('mounts the portal container', async ({ page }) => {
    await expect(page.locator('#bukazu-app')).toBeAttached();
  });
});

// ---------------------------------------------------------------------------
// Booking form – cancel_insurance enabled
// ---------------------------------------------------------------------------

test.describe('Booking form – with cancel insurance', () => {
  test.beforeEach(async ({ page }) => {
    await interceptApi(page, makeHouse(true));
    await page.goto('/calendar.html');
  });

  test('renders the page heading', async ({ page }) => {
    await expect(page.locator('h1')).toHaveText('Bukazu Test Calendar');
  });

  test('portal container is mounted', async ({ page }) => {
    await expect(page.locator('#bukazu-app')).toBeAttached();
  });
});

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

test.describe('Booking form – error boundary', () => {
  test('invalid-calendar page renders the page heading', async ({ page }) => {
    await page.goto('/invalid-calendar.html');
    await expect(page.locator('h1')).toHaveText('Bukazu Test Calendar');
  });
});

// ---------------------------------------------------------------------------
// Modal – open / close interactions
// ---------------------------------------------------------------------------

const AVAILABILITY_URL =
  'https://api.bukazu.com/portal_api/v1/accommodations/availability**';
const PRICE_URL = 'https://api.bukazu.com/portal_api/v1/accommodations/price**';
const PORTAL_CONFIG_URL = 'https://api.bukazu.com/portal_api/v1/config/**';
const AVAILABILITY_MONTHS_BEFORE = 1;
const AVAILABILITY_START_DAY = 20;
const AVAILABILITY_MONTHS_AFTER = 3;
const AVAILABILITY_END_DAY = 30;

function makeAvailabilityResponse() {
  const availabilities = [];
  // Cover a wide range around the current date so every calendar cell has an
  // entry (incl. partial weeks shown at the edges of each month).
  const now = new Date();
  const start = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - AVAILABILITY_MONTHS_BEFORE,
      AVAILABILITY_START_DAY
    )
  );
  const end = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() + AVAILABILITY_MONTHS_AFTER,
      AVAILABILITY_END_DAY
    )
  );
  for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    availabilities.push({
      date: d.toISOString().split('T')[0],
      arrival: true,
      arrival_time_from: null,
      arrival_time_to: null,
      departure: true,
      departure_time: null,
      min_nights: 3,
      max_nights: 14,
      special_offer: 0
    });
  }
  return {
    name: 'E2E Test House',
    last_minute_days: 0,
    availabilities,
    discounts: []
  };
}

async function interceptAvailability(page: import('@playwright/test').Page) {
  await page.route(AVAILABILITY_URL, (route) => {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(makeAvailabilityResponse())
    });
  });
}

function makeRestPriceResponse(house: object) {
  const houseData = house as {
    booking_price?: { optional_house_costs?: unknown[]; total_price?: number };
    [key: string]: unknown;
  };
  const totalPrice = houseData.booking_price?.total_price ?? 1200;
  return {
    arrival_date: '2025-01-01',
    departure_date: '2025-01-05',
    arrival_time: null,
    departure_time: null,
    currency: 'EUR',
    nights: 4,
    base_price: totalPrice,
    total_price: totalPrice,
    insurances: { cancel_insurance: 0, insurance_costs: 0 },
    on_site_house_costs: [],
    optional_house_costs: houseData.booking_price?.optional_house_costs ?? [],
    required_house_costs: [],
    rent_price: totalPrice,
    discount: 0,
    discounted_price: totalPrice,
    total_costs: {
      sub_total: totalPrice,
      total_price: totalPrice,
      insurances: {
        cancel_insurance: 0,
        insurance_costs: 0
      },
      required_costs: {
        not_on_site: [],
        on_site: []
      },
      optional_costs: {
        not_on_site: [],
        on_site: []
      }
    },
    person_percentages: null,
    night_percentages: null
  };
}

async function interceptPrice(
  page: import('@playwright/test').Page,
  house: object
) {
  await page.route(PRICE_URL, (route) => {
    const response = makeRestPriceResponse(house);
    // The booking form requests the accommodation metadata along with the
    // price, so it needs no separate detail call.
    const url = new URL(route.request().url());
    if (url.searchParams.get('include_accommodation') === 'true') {
      const { booking_price: _ignoredBookingPrice, ...accommodation } =
        house as { booking_price?: unknown; [key: string]: unknown };
      Object.assign(response, { accommodation });
    }
    response.currency = url.searchParams.get('currency') ?? response.currency;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response)
    });
  });
}

async function interceptPortalConfig(
  page: import('@playwright/test').Page,
  extraSettings: object = {}
) {
  await page.route(PORTAL_CONFIG_URL, (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/settings')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          name: 'E2E Portal',
          domain: 'example.com',
          portal_code: 'E2E',
          commission: '',
          use_custom_commission: false,
          colors: {
            button: '#111',
            button_cta: '#111',
            discount: '#111',
            cell: '#111',
            booked: '#111',
            arrival: '#111',
            departure: '#111'
          },
          booking_form: {
            show_months_amount: 2,
            show_months_in_a_row_amount: 2,
            children_allowed: false,
            babies_allowed: false,
            babies_till_age: 2,
            children_from_age: 3,
            children_till_age: 17,
            adults_from_age: 18,
            show_discount_code: false,
            language_selector_visible: false,
            redirect_urls: {
              nl: null,
              en: null,
              de: null,
              fr: null,
              es: null,
              it: null
            }
          },
          filters_form: {
            show: false,
            location: 'left',
            mode: 'grid',
            no_results: 0,
            fixed_mobile: false,
            show_price: true,
            show_persons: true,
            show_bedrooms: true,
            show_bathrooms: true,
            show_country: true,
            show_region: true,
            show_city: true
          },
          labels: {},
          ...extraSettings
        })
      });
    }
    if (
      pathname.endsWith('/booking-fields') ||
      pathname.endsWith('/filter-fields')
    ) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    }
    return route.continue();
  });
}

const houseWithOptionalCostDescription = makeHouse(false, {
  booking_price: {
    total_price: 1200,
    required_house_costs: [],
    total_costs: {
      sub_total: 1200,
      total_price: 1200,
      insurances: { cancel_insurance: 0, insurance_costs: 0 },
      required_costs: { not_on_site: [], on_site: [] },
      optional_costs: { not_on_site: [], on_site: [] }
    },
    optional_house_costs: [
      {
        id: '1',
        name: 'Cleaning fee',
        method: 'per_booking',
        max_available: 1,
        amount: 50,
        method_name: 'Per booking',
        description: 'Mandatory cleaning service included in your booking.'
      }
    ]
  }
});

async function navigateToBookingForm(page: import('@playwright/test').Page) {
  await page.goto('/calendar.html');
  const arrivalCandidates = page.locator(
    'div[role="button"].arrival, div[role="button"].departure-arrival'
  );
  const departureCandidates = page.locator('div[role="button"].departure');
  await arrivalCandidates.first().waitFor({ state: 'visible' });

  // Select the first arrival date that yields departure options.
  const arrivalCount = await arrivalCandidates.count();
  let hasDeparture = false;
  for (let i = 0; i < arrivalCount; i += 1) {
    await arrivalCandidates.nth(i).click();
    try {
      await departureCandidates
        .first()
        .waitFor({ state: 'visible', timeout: 1000 });
      hasDeparture = true;
      break;
    } catch {
      // Try the next arrival candidate.
    }
  }
  expect(hasDeparture).toBe(true);
  // Select a departure date (min_nights=3, so at least 3 nights after arrival).
  await departureCandidates.first().click();
  // Click the "Calculate" button to start the booking form.
  await page.locator('button.button').click();
  // Wait for the booking form to mount.
  await page.locator('.info-button').first().waitFor({ state: 'attached' });
}

test.describe('Booking form – modal', () => {
  test.beforeEach(async ({ page }) => {
    await interceptPortalConfig(page);
    await interceptAvailability(page);
    await interceptPrice(page, houseWithOptionalCostDescription);
    await interceptApi(page, houseWithOptionalCostDescription);
  });

  test('dialog is closed on load', async ({ page }) => {
    await page.goto('/calendar.html');
    await expect(page.locator('dialog[open]')).not.toBeAttached();
  });

  test('opens the dialog when the info button is clicked', async ({ page }) => {
    await navigateToBookingForm(page);
    await page.locator('.info-button').first().click();
    await expect(page.locator('dialog.bukazu-modal[open]')).toBeVisible();
  });

  test('shows the optional cost description inside the modal', async ({
    page
  }) => {
    await navigateToBookingForm(page);
    await page.locator('.info-button').first().click();
    await expect(page.locator('dialog.bukazu-modal[open]')).toContainText(
      'Mandatory cleaning service included in your booking.'
    );
  });

  test('closes the dialog when the close button is clicked', async ({
    page
  }) => {
    await navigateToBookingForm(page);
    await page.locator('.info-button').first().click();
    await page
      .locator('dialog.bukazu-modal[open] .bukazu-modal-footer button')
      .click();
    await expect(page.locator('dialog.bukazu-modal[open]')).not.toBeAttached();
  });

  test('closes the dialog when the Escape key is pressed', async ({ page }) => {
    await navigateToBookingForm(page);
    await page.locator('.info-button').first().click();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.bukazu-modal[open]')).not.toBeAttached();
  });

  test('can be reopened after closing', async ({ page }) => {
    await navigateToBookingForm(page);
    await page.locator('.info-button').first().click();
    await page
      .locator('dialog.bukazu-modal[open] .bukazu-modal-footer button')
      .click();
    await page.locator('.info-button').first().click();
    await expect(page.locator('dialog.bukazu-modal[open]')).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// Calendar page – choosing a stay
// ---------------------------------------------------------------------------

/**
 * A day of the second visible month. That month lies ahead completely, so all
 * its days can be chosen whatever today is.
 */
function dayOfNextMonth(page: import('@playwright/test').Page, day: number) {
  return page
    .locator('.bu-calendar')
    .nth(1)
    .locator('div[role="button"]')
    .nth(day - 1);
}

/** Opens the calendar and picks the 5th to the 10th of next month. */
async function chooseStay(page: import('@playwright/test').Page) {
  await page.goto('/calendar.html');
  await dayOfNextMonth(page, 5).click();
  await dayOfNextMonth(page, 10).click();
  await expect(page.locator('.bu-stay-next')).toBeEnabled();
}

test.describe('Calendar page – choosing a stay', () => {
  test.beforeEach(async ({ page }) => {
    await interceptPortalConfig(page, {
      currencies: {
        multi_currency: true,
        default: 'EUR',
        allowed: ['EUR', 'USD']
      }
    });
    await interceptAvailability(page);
    await interceptPrice(page, makeHouse(false));
    await interceptApi(page, makeHouse(false));
  });

  test('pages through the months and keeps the focus on the button', async ({
    page
  }) => {
    await page.goto('/calendar.html');
    const title = page.locator('.bu-month-title').first();
    const previous = page.locator('button.bu-month-nav').first();
    const next = page.locator('button.bu-month-nav').last();
    await expect(previous).toBeDisabled();
    const firstMonth = (await title.textContent()) ?? '';

    await next.focus();
    await page.keyboard.press('Enter');
    await expect(title).not.toHaveText(firstMonth);
    await expect(next).toBeFocused();
    await expect(previous).toBeEnabled();

    await previous.click();
    await expect(title).toHaveText(firstMonth);
    await expect(previous).toBeDisabled();
  });

  test('previews the stay while hovering possible departures', async ({
    page
  }) => {
    await page.goto('/calendar.html');
    await dayOfNextMonth(page, 5).click();

    await dayOfNextMonth(page, 10).hover();
    await expect(dayOfNextMonth(page, 5)).toHaveClass(/bu-preview-start/);
    await expect(dayOfNextMonth(page, 7)).toHaveClass(/bu-preview-in(\s|$)/);
    await expect(dayOfNextMonth(page, 10)).toHaveClass(/bu-preview-end/);

    // Shorter than the minimum of three nights.
    await dayOfNextMonth(page, 6).hover();
    await expect(dayOfNextMonth(page, 6)).toHaveClass(/bu-preview-invalid/);
    await expect(dayOfNextMonth(page, 6)).toHaveAttribute('data-bu-tip', /3/);

    await page.locator('.bu-assistance').hover();
    await expect(page.locator('.bu-preview')).toHaveCount(0);
  });

  test('prices and books in the chosen currency', async ({ page }) => {
    await chooseStay(page);
    const price = page.locator('.bu-stay-price-value');
    await expect(price).toContainText('€');

    await page.locator('#bu-currency').selectOption('USD');
    await expect(price).toContainText('$');

    const formPrice = page.waitForRequest((request) => {
      const { pathname, searchParams } = new URL(request.url());
      return (
        pathname.endsWith('/accommodations/price') &&
        searchParams.get('include_accommodation') === 'true'
      );
    });
    await page.locator('.bu-stay-next').click();
    const { searchParams } = new URL((await formPrice).url());
    expect(searchParams.get('currency')).toBe('USD');

    await page.locator('.return-link').click();
    await expect(page.locator('#bu-currency')).toHaveValue('USD');
  });

  test('keeps the stay when going back from the form', async ({ page }) => {
    await chooseStay(page);
    const assistance = page.locator('.bu-assistance');
    const chosen = (await assistance.textContent()) ?? '';
    const month =
      (await page.locator('.bu-month-title').nth(1).textContent()) ?? '';
    const persons = page.locator('.calendar--picker--persons');
    await persons.selectOption('5');

    await page.locator('.bu-stay-next').click();
    await expect(page.locator('form.form')).toBeVisible();
    await expect(page.locator('.bu-months')).toHaveCount(0);

    await page.locator('.return-link').click();
    await expect(page.locator('form.form')).toHaveCount(0);
    await expect(assistance).toHaveText(chosen);
    await expect(persons).toHaveValue('5');
    // The calendar opens on the month of the stay.
    await expect(page.locator('.bu-month-title').first()).toHaveText(month);
    const days = page
      .locator('.bu-calendar')
      .first()
      .locator('div[role="button"]');
    await expect(days.nth(4)).toHaveClass(/bu-stay-start/);
    await expect(days.nth(9)).toHaveClass(/bu-stay-end/);

    await page.locator('.bu-stay-clear').click();
    await expect(page.locator('.bu-stay-next')).toBeDisabled();
  });
});

// ---------------------------------------------------------------------------
// Campground map – booking a pitch
// ---------------------------------------------------------------------------

/** The date that many days from now, as yyyy-MM-dd. */
function daysAhead(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().split('T')[0];
}

async function interceptMap(page: import('@playwright/test').Page) {
  const image =
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"/>';
  const pitch = (id: string, instanceId: number, x: number) => ({
    id,
    object_code: 'PITCH1',
    instance_id: instanceId,
    x,
    y: 50,
    name: `Pitch ${instanceId}`,
    house_type: 'camping_place'
  });
  await page.route(/\/accommodations\/map\?/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        location_id: 7,
        name: 'E2E Campground',
        image_url: `data:image/svg+xml,${encodeURIComponent(image)}`,
        spots: [pitch('a', 11, 25), pitch('b', 12, 75)]
      })
    })
  );
  await page.route(/\/accommodations\/map\/availability\?/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        spots: [
          { id: 'a', available: false, price: null },
          {
            id: 'b',
            available: true,
            price: { total_price: 84, currency: 'EUR' }
          }
        ]
      })
    })
  );
}

test.describe('Campground map – booking a pitch', () => {
  test('opens the form for the pitch and goes back to the map', async ({
    page
  }) => {
    await interceptPortalConfig(page);
    await interceptPrice(page, makeHouse(false, { code: 'PITCH1' }));
    await interceptMap(page);
    await page.goto('/e2e/fixtures/map.html');

    const arrival = page.locator('input[name="arrival"]');
    const departure = page.locator('input[name="departure"]');
    await arrival.fill(daysAhead(30));
    await departure.fill(daysAhead(37));
    await page.locator('select[name="persons"]').selectOption('3');
    await expect(page.locator('.bu-map-spot').first()).toHaveAttribute(
      'data-state',
      'booked'
    );
    await page.locator('.bu-map-spot[data-state="free"]').click();

    const formPrice = page.waitForRequest(/\/accommodations\/price\?/);
    await page.locator('.bu-map-book').click();
    const { searchParams } = new URL((await formPrice).url());
    expect(Object.fromEntries(searchParams)).toMatchObject({
      object_code: 'PITCH1',
      starts_at: daysAhead(30),
      ends_at: daysAhead(37),
      persons: '3'
    });
    await expect(page.locator('.bu-booking-pitch')).toHaveText('Pitch 12');
    await expect(page.locator('.bu-map')).toBeHidden();

    // The map asks again which pitches are free, for the same dates.
    const checked = page.waitForRequest(/\/map\/availability\?/);
    await page.locator('.return-link').click();
    await checked;
    await expect(page.locator('form.form')).toHaveCount(0);
    await expect(page.locator('.bu-map')).toBeVisible();
    await expect(arrival).toHaveValue(daysAhead(30));
    await expect(departure).toHaveValue(daysAhead(37));
  });
});
