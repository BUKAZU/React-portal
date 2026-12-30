import type { Page } from '@playwright/test';

const PORTAL_CONFIG_URL = 'https://api.bukazu.com/portal_api/v1/config/**';

/** Answers the settings and form fields every portal asks for first. */
export async function interceptPortalConfig(
  page: Page,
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
