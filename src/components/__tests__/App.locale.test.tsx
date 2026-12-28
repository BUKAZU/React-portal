/**
 * Changing the language through App, with the real calendar page and booking
 * form. Only the API and the months are replaced.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from '../App';
import { loadPortalSite } from '../loadPortalSite';
import type { MonthsProps } from '../CalendarPage/CalendarParts/calendarView';
import { fetchAccommodationDetail } from '../../_lib/accommodation';
import { fetchQuote } from '../../_lib/articles';
import { createBooking, CreateBookingError } from '../../_lib/create_booking';
import { fetchPrice } from '../../_lib/price';
import { reportError } from '../../_lib/sentry';
import { article, quote } from '../../__mocks__/articleFixtures';
import type { LocaleType } from '../../types';

jest.mock('../icons/loading.svg', () => () => <svg data-testid="loading" />);
jest.mock('../loadPortalSite', () => ({ loadPortalSite: jest.fn() }));
jest.mock('../../_lib/accommodation', () => ({
  ...jest.requireActual('../../_lib/accommodation'),
  fetchAccommodationDetail: jest.fn()
}));
jest.mock('../../_lib/price', () => ({
  ...jest.requireActual('../../_lib/price'),
  fetchPrice: jest.fn()
}));
jest.mock('../../_lib/articles', () => ({
  ...jest.requireActual('../../_lib/articles'),
  fetchQuote: jest.fn()
}));
jest.mock('../../_lib/create_booking', () => ({
  ...jest.requireActual('../../_lib/create_booking'),
  createBooking: jest.fn()
}));
jest.mock('../../_lib/sentry', () => ({ reportError: jest.fn() }));
jest.mock('../../_lib/Tracking', () => ({
  ...jest.requireActual('../../_lib/Tracking'),
  getSessionIdentifier: () => 'session',
  TrackEvent: jest.fn()
}));
jest.mock('../../_lib/msgpack', () => ({
  loadDecodedMsgpack: () =>
    Promise.resolve({ stay_details: 'Je verblijf', book: 'Boeken' })
}));
jest.mock('../CalendarPage/formParts/RequiredBookingFields', () => []);
jest.mock('../CalendarPage/CalendarParts/calendarView', () => ({
  ...jest.requireActual('../CalendarPage/CalendarParts/calendarView'),
  mountMonths: (node: HTMLElement, props: MonthsProps) => {
    for (const [date, arrival] of [
      ['2027-07-01', true],
      ['2027-07-08', false]
    ] as const) {
      const button = node.ownerDocument.createElement('button');
      button.className = arrival ? 'arrival' : 'departure';
      button.addEventListener('click', () =>
        props.onDayClick({
          date,
          arrival,
          departure: !arrival,
          min_nights: 7,
          max_nights: 14,
          special_offer: 0
        })
      );
      node.append(button);
    }
    return { update: () => undefined, destroy: () => node.replaceChildren() };
  }
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const portalSite = () => ({
  portal_code: 'TEST',
  options: {
    bookingFields: [
      { id: 'first_name', label: 'First name', required: true, type: 'text' }
    ]
  },
  colorsConfiguration: {},
  bookingFormConfiguration: {
    show_months_amount: 1,
    show_months_in_a_row_amount: 1,
    redirect_urls: {}
  }
});

/** The names of the article differ by language, as the API translates them. */
const house = (locale: string) => ({
  code: 'HOUSE1',
  name: 'House',
  house_type: 'house',
  persons: 6,
  max_nights: 14,
  babies_extra: 0,
  discounts: '',
  articles: [
    article({
      code: 'wood',
      article_type: 'sellable',
      name: locale === 'nl' ? 'Brandhout' : 'Firewood',
      requires_house_booking: true
    })
  ]
});

const booked = {
  booking_nr: 'B1',
  status: 'new',
  is_option: false,
  payment_url: null,
  redirect_url: null
};

let container: HTMLDivElement;
let root: Root;

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) {
      await new Promise((resolve) => setTimeout(resolve));
    }
  });
const render = async (locale: LocaleType) => {
  await act(async () =>
    root.render(
      <App
        config={{
          locale,
          portalCode: 'TEST',
          objectCode: 'HOUSE1',
          apiUrl: 'https://api.test'
        }}
      />
    )
  );
  await flush();
};
const find = <T extends Element = HTMLElement>(selector: string) =>
  container.querySelector(selector) as T;
const click = async (selector: string) => {
  act(() => find(selector).click());
  await flush();
};
const nameField = () => find<HTMLInputElement>('[name="first_name"]');
const submitButton = () => find<HTMLButtonElement>('.bu-calendar-button');
const submit = async () => {
  act(() => {
    find('form.bu-booking').dispatchEvent(
      new Event('submit', { cancelable: true })
    );
  });
  await flush();
};
const fillIn = async () => {
  await render('en');
  await click('.arrival');
  await click('.departure');
  await click('.bu-stay-next');
  act(() => {
    nameField().value = 'Jane';
    nameField().dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click('[data-focus="wood|toggle"]');
};

beforeEach(() => {
  jest.clearAllMocks();
  window.__localeId__ = undefined;
  (loadPortalSite as jest.Mock).mockImplementation(async () => portalSite());
  (fetchAccommodationDetail as jest.Mock).mockImplementation(
    async ({ locale }) => house(locale)
  );
  (fetchPrice as jest.Mock).mockImplementation(async ({ locale }) => ({
    total_price: 700,
    currency: 'EUR',
    optional_house_costs: [],
    accommodation: house(locale)
  }));
  (fetchQuote as jest.Mock).mockResolvedValue(quote());
  (createBooking as jest.Mock).mockReset().mockResolvedValue(booked);
  HTMLDialogElement.prototype.showModal = jest.fn();
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('changing the language while booking', () => {
  it('keeps the dates, the details and the extras', async () => {
    await fillIn();
    await render('nl');

    expect(window.__localeId__).toBe('nl');
    expect(container.textContent).toContain('Je verblijf');
    expect(container.textContent).toContain('Brandhout');
    expect(nameField().value).toBe('Jane');
    expect(find('[data-code="wood"]').classList).toContain('bu-added');

    await submit();
    const [{ payload, locale }] = (createBooking as jest.Mock).mock.calls[0];
    expect(locale).toBe('nl');
    expect(payload).toMatchObject({
      starts_at: '2027-07-01',
      ends_at: '2027-07-08',
      articles: [{ code: 'wood', quantity: 1 }]
    });
  });

  it('keeps the page until the new language is there', async () => {
    await fillIn();
    (loadPortalSite as jest.Mock).mockReturnValue(new Promise(() => undefined));
    const field = nameField();
    await render('nl');

    expect(nameField()).toBe(field);
    expect(window.__localeId__).toBe('en');
    expect(find('[data-testid="loading"]')).toBeNull();
  });

  it('loads another accommodation in the new language only', async () => {
    await fillIn();
    (loadPortalSite as jest.Mock).mockReturnValue(new Promise(() => undefined));
    const other = (locale: LocaleType) =>
      act(async () =>
        root.render(
          <App
            config={{
              locale,
              portalCode: 'TEST',
              objectCode: 'HOUSE2',
              apiUrl: 'https://api.test'
            }}
          />
        )
      );
    await other('nl');
    expect(find('[data-testid="loading"]')).not.toBeNull();
    expect(fetchAccommodationDetail).not.toHaveBeenCalledWith(
      expect.objectContaining({ objectCode: 'HOUSE2' })
    );

    // Nothing of the new one is on screen, so a failure has to be shown.
    (loadPortalSite as jest.Mock).mockRejectedValue(new Error('gone'));
    await other('de');
    await flush();
    expect(find('.bukazu-error-message').textContent).toContain('gone');
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it('keeps the number of persons chosen on the calendar', async () => {
    await render('en');
    await click('.arrival');
    await click('.departure');
    const persons = () => find<HTMLSelectElement>('.calendar--picker--persons');
    act(() => {
      persons().value = '5';
      persons().dispatchEvent(new Event('change'));
    });
    await render('nl');

    expect(persons().value).toBe('5');
  });

  it('keeps the page when the new language fails to load', async () => {
    await fillIn();
    (loadPortalSite as jest.Mock).mockRejectedValue(new Error('offline'));
    const field = nameField();
    await render('nl');

    expect(nameField()).toBe(field);
    expect(window.__localeId__).toBe('en');
    expect(reportError).toHaveBeenCalledWith(new Error('offline'));
  });

  it('does not send a booking again that is still being sent', async () => {
    let answer: (value: unknown) => void = () => undefined;
    (createBooking as jest.Mock).mockReturnValue(
      new Promise((resolve) => (answer = resolve))
    );
    await fillIn();
    await submit();
    await render('nl');

    expect(submitButton().disabled).toBe(true);
    expect(container.textContent).toContain('Creating booking...');
    await submit();
    expect(createBooking).toHaveBeenCalledTimes(1);

    // The new form is the one that hears how it ended.
    await act(async () => answer(booked));
    await flush();
    expect(find('dialog')).not.toBeNull();
    expect(container.textContent).not.toContain('Creating booking...');
    expect(submitButton().disabled).toBe(true);
  });

  it('does not book the same stay twice, or price it again', async () => {
    await fillIn();
    await submit();
    const asked = (fetchPrice as jest.Mock).mock.calls.length;
    await render('nl');
    expect(fetchPrice).toHaveBeenCalledTimes(asked);

    expect(submitButton().disabled).toBe(true);
    expect(find('dialog')).not.toBeNull();
    await submit();
    expect(createBooking).toHaveBeenCalledTimes(1);
  });

  it('shows the new form why a booking sent before was refused', async () => {
    let refuse: (reason: unknown) => void = () => undefined;
    (createBooking as jest.Mock).mockReturnValue(
      new Promise((_resolve, reject) => (refuse = reject))
    );
    await fillIn();
    await submit();
    const [{ payload }] = (createBooking as jest.Mock).mock.calls[0];
    await render('nl');

    await act(async () =>
      refuse(
        new CreateBookingError(422, ['Taken'], undefined, [
          { code: 'wood', line: payload.articles[0] }
        ])
      )
    );
    await flush();
    expect(find('.bu-extras-notice').textContent).toContain('booking_not_made');
    expect(submitButton().disabled).toBe(false);
  });
});
