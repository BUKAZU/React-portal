import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import BookingForm from '../BookingForm';
import { mountStayPrice } from '../PriceField/priceView';
import { AppContext } from '../../AppContext';
import {
  CalendarContext,
  CalendarContextDispatch
} from '../CalendarParts/CalendarContext';
import { PitchContext, type Pitch } from '../PitchContext';
import { TrackEvent } from '../../../_lib/Tracking';
import { fetchPrice, PriceUnavailableError } from '../../../_lib/price';
import { resetTrackOnce } from '../../../_lib/track_once';
import type { AppPortalSite } from '../../loadPortalSite';
import type { BookingType } from '../calender_types';
import type { BookingFormProps } from '../bookingFormView';
import type { BuDate } from '../../../types';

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

jest.mock('../../CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'EUR' })
}));

jest.mock('../bookingFormView', () => ({
  createBookingStore: () => ({}),
  mountBookingForm: (node: HTMLElement) => {
    const update = ({
      house,
      outdated
    }: Pick<BookingFormProps, 'house' | 'outdated'>) => {
      const price = house.booking_price!;
      const costs = price.optional_house_costs;
      node.innerHTML = '<div data-testid="booking-form"></div>';
      const form = node.firstElementChild as HTMLElement;
      form.dataset.outdated = String(outdated);
      form.dataset.times = `${price.arrival_time}/${price.departure_time}`;
      form.textContent = `${house.name}:${costs.length}:${costs[0]?.id}`;
    };
    return { update, destroy: () => node.replaceChildren() };
  }
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockTrackEvent = TrackEvent as jest.Mock;
const mockedFetchPrice = mockFetchPrice as jest.MockedFunction<
  typeof fetchPrice
>;

const arrival: BuDate = {
  date: '2030-06-03',
  arrival: true,
  departure: false,
  min_nights: 3,
  max_nights: 14,
  special_offer: 0
};
const departure: BuDate = { ...arrival, date: '2030-06-10', departure: true };
const booking: BookingType = {
  selectedDate: new Date(2030, 5, 3),
  arrivalDate: arrival,
  departureDate: departure,
  bookingStarted: true,
  persons: 2
};
const accommodation = { id: 1, code: 'H1', name: 'Chalet', persons: 6 };
const priceResponse = (name = 'Chalet') => ({
  total_price: 1100,
  currency: 'EUR',
  optional_house_costs: [
    {
      id: 11,
      name: 'Linen',
      method: 'per_person',
      max_available: 6,
      amount: 12.5,
      method_name: 'per person',
      description: 'Fresh linen'
    }
  ],
  accommodation: { ...accommodation, name }
});

function day(date: string): BuDate {
  return {
    date,
    arrival: true,
    departure: true,
    min_nights: 1,
    max_nights: 14,
    special_offer: 0
  };
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

function renderForm(arrival: string, departure: string) {
  act(() => {
    root.render(
      <AppContext.Provider
        value={{
          locale: 'en',
          portalCode: 'TEST',
          objectCode: 'HOUSE1',
          apiUrl: 'https://api.bukazu.com/graphql'
        }}
      >
        <CalendarContext.Provider
          value={{
            selectedDate: null,
            arrivalDate: day(arrival),
            departureDate: day(departure),
            bookingStarted: true,
            persons: 2
          }}
        >
          <BookingForm portalSite={{} as AppPortalSite} />
        </CalendarContext.Provider>
      </AppContext.Provider>
    );
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  resetTrackOnce();
  mockedFetchPrice.mockReset();
  mockFetchPrice.mockResolvedValue({
    total_price: 1500,
    currency: 'EUR',
    optional_house_costs: [],
    accommodation: { id: 'HOUSE1', name: 'House' }
  });
  (window as any).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

const mockDispatch = jest.fn();

async function render(
  state: BookingType = booking,
  pitch: Pitch | null = null
) {
  await act(async () => {
    root.render(
      <AppContext.Provider
        value={{
          locale: 'en',
          portalCode: 'TEST',
          objectCode: 'H1',
          apiUrl: 'https://api.example.com'
        }}
      >
        <CalendarContextDispatch.Provider value={mockDispatch}>
          <PitchContext.Provider value={pitch}>
            <CalendarContext.Provider value={state}>
              <BookingForm portalSite={{} as any} />
            </CalendarContext.Provider>
          </PitchContext.Provider>
        </CalendarContextDispatch.Provider>
      </AppContext.Provider>
    );
    await Promise.resolve();
  });
}

describe('BookingForm', () => {
  it('shows a spinner until the price with the accommodation arrives', async () => {
    mockedFetchPrice.mockReturnValue(new Promise(() => undefined));
    await render();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('builds the house with its bookable extras and renders the form', async () => {
    mockedFetchPrice.mockResolvedValue(priceResponse() as any);
    await render();
    expect(mockedFetchPrice).toHaveBeenCalledWith(
      expect.objectContaining({
        startsAt: '2030-06-03',
        endsAt: '2030-06-10',
        persons: 2,
        includeAccommodation: true
      })
    );
    expect(
      container.querySelector('[data-testid="booking-form"]')?.textContent
    ).toBe('Chalet:1:11');
  });

  it('keeps the form mounted while the dates change', async () => {
    mockedFetchPrice.mockResolvedValue(priceResponse() as any);
    await render();
    mockedFetchPrice.mockReturnValue(new Promise(() => undefined));
    await render({
      ...booking,
      arrivalDate: { ...arrival, date: '2030-07-01' },
      departureDate: { ...departure, date: '2030-07-08' }
    });
    expect(mockedFetchPrice).toHaveBeenCalledTimes(2);
    expect(container.querySelector('svg')).toBeNull();
    expect(
      container.querySelector('[data-testid="booking-form"]')
    ).not.toBeNull();
  });

  it('tells the form that the house is not for the new dates yet', async () => {
    const outdated = () =>
      container
        .querySelector('[data-testid="booking-form"]')!
        .getAttribute('data-outdated');
    mockedFetchPrice.mockResolvedValue(priceResponse() as any);
    await render();
    expect(outdated()).toBe('false');

    let answer: (price: unknown) => void = () => undefined;
    mockedFetchPrice.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }) as never
    );
    await render({
      ...booking,
      departureDate: { ...departure, date: '2030-06-12' }
    });
    expect(outdated()).toBe('true');

    await act(async () => {
      answer(priceResponse());
      await Promise.resolve();
    });
    expect(outdated()).toBe('false');
  });

  it('explains when the period has no price', async () => {
    mockedFetchPrice.mockRejectedValue(new PriceUnavailableError());
    await render();
    expect(container.textContent).toContain('No prices');
  });

  it('quotes the price for the persons of the stay', async () => {
    await render({ ...booking, persons: 8 });
    expect(mockedFetchPrice).toHaveBeenCalledWith(
      expect.objectContaining({ persons: 8 })
    );
  });

  it('asks for a price without persons when none were chosen', async () => {
    await render({ ...booking, persons: 0 });
    expect(mockedFetchPrice).toHaveBeenCalledWith(
      expect.objectContaining({ persons: undefined })
    );
  });

  it('hands the arrival and departure times to the form', async () => {
    mockedFetchPrice.mockResolvedValue({
      ...priceResponse(),
      arrival_time: '16:00',
      departure_time: '11:00'
    } as any);
    await render();
    expect(
      container
        .querySelector('[data-testid="booking-form"]')
        ?.getAttribute('data-times')
    ).toBe('16:00/11:00');
  });

  it('offers a way back to the calendar when the price fails', async () => {
    mockedFetchPrice.mockRejectedValue(new PriceUnavailableError());
    await render();
    const back = container.querySelector<HTMLButtonElement>('.return-link');
    expect(back?.textContent).toBe('Back to calendar');
    act(() => {
      back!.click();
    });
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'return' });
  });

  it('shows the generic message when the request rejects with a non-error', async () => {
    mockedFetchPrice.mockRejectedValue('down');
    await render();
    expect(container.textContent).toContain('something went wrong');
  });

  it('ignores an answer, or a failure, for dates that were changed since', async () => {
    let resolveFirst: (value: unknown) => void = () => undefined;
    let rejectSecond: (error: Error) => void = () => undefined;
    mockedFetchPrice
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve;
        }) as never
      )
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          rejectSecond = reject;
        }) as never
      )
      .mockReturnValueOnce(new Promise(() => undefined) as never);

    await render();
    await render({
      ...booking,
      arrivalDate: { ...arrival, date: '2030-07-01' }
    });
    await render({
      ...booking,
      arrivalDate: { ...arrival, date: '2030-08-01' }
    });
    await act(async () => {
      resolveFirst(priceResponse());
      rejectSecond(new Error('down'));
      await Promise.resolve();
    });

    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.textContent).not.toContain('something went wrong');
  });

  it('offers a way back to the map when the price of a pitch fails', async () => {
    mockedFetchPrice.mockRejectedValue(new Error('down'));
    await render(booking, { instanceId: 3, name: 'Pitch 3' });
    expect(container.querySelector('.return-link')?.textContent).toBe(
      'Back to the map'
    );
  });

  it('shows the generic message on other failures and on a response without accommodation', async () => {
    mockedFetchPrice.mockRejectedValue(new Error('down'));
    await render();
    expect(container.textContent).toContain('something went wrong');

    mockedFetchPrice.mockResolvedValue({
      ...priceResponse(),
      accommodation: undefined
    } as any);
    act(() => {
      root.unmount();
    });
    act(() => {
      root = createRoot(container);
    });
    await render();
    expect(container.textContent).toContain('something went wrong');
  });
});

describe('BookingForm tracking', () => {
  it('tracks booking_started once the form is shown', async () => {
    renderForm('2025-07-01', '2025-07-08');
    await flush();

    expect(mockTrackEvent).toHaveBeenCalledTimes(1);
    expect(mockTrackEvent).toHaveBeenCalledWith({
      house_code: 'HOUSE1',
      portal_code: 'TEST',
      locale: 'en',
      interaction_type: 'booking_started',
      interaction_info: {
        arrival: '2025-07-01',
        departure: '2025-07-08',
        persons: 2
      }
    });
  });

  it('does not track while the price is loading', () => {
    mockFetchPrice.mockReturnValue(new Promise(() => {}));

    renderForm('2025-07-01', '2025-07-08');

    expect(mockTrackEvent).not.toHaveBeenCalled();
  });

  it('does not track again when re-rendered for the same stay', async () => {
    renderForm('2025-07-01', '2025-07-08');
    await flush();
    renderForm('2025-07-01', '2025-07-08');
    await flush();

    expect(mockTrackEvent).toHaveBeenCalledTimes(1);
  });

  it('tracks again when the dates change', async () => {
    renderForm('2025-07-01', '2025-07-08');
    await flush();
    renderForm('2025-07-08', '2025-07-15');
    await flush();

    expect(mockTrackEvent).toHaveBeenCalledTimes(2);
    expect(mockTrackEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        interaction_info: {
          arrival: '2025-07-08',
          departure: '2025-07-15',
          persons: 2
        }
      })
    );
  });

  it('does not track new dates until their price has loaded', async () => {
    renderForm('2025-07-01', '2025-07-08');
    await flush();
    mockFetchPrice.mockReturnValue(new Promise(() => {}));

    renderForm('2025-07-08', '2025-07-15');
    await flush();

    expect(mockTrackEvent).toHaveBeenCalledTimes(1);
  });

  it('does not track when the price request fails', async () => {
    mockFetchPrice.mockRejectedValue(new Error('unavailable'));

    renderForm('2025-07-01', '2025-07-08');
    await flush();

    expect(mockTrackEvent).not.toHaveBeenCalled();
  });

  it('tracks a stay once when returning to earlier dates', async () => {
    renderForm('2025-07-01', '2025-07-08');
    await flush();
    renderForm('2025-07-08', '2025-07-15');
    await flush();
    renderForm('2025-07-01', '2025-07-08');
    await flush();

    expect(mockTrackEvent).toHaveBeenCalledTimes(2);
  });

  it('tracks price_unavailable once when the stay has no price', async () => {
    mockFetchPrice.mockRejectedValue(
      new PriceUnavailableError('2025-07-01', '2025-07-08')
    );

    renderForm('2025-07-01', '2025-07-08');
    await flush();
    renderForm('2025-07-08', '2025-07-15');
    await flush();
    renderForm('2025-07-01', '2025-07-08');
    await flush();

    expect(mockTrackEvent).toHaveBeenCalledTimes(2);
    expect(mockTrackEvent).toHaveBeenNthCalledWith(1, {
      house_code: 'HOUSE1',
      portal_code: 'TEST',
      locale: 'en',
      interaction_type: 'price_unavailable',
      interaction_info: { arrival: '2025-07-01', departure: '2025-07-08' }
    });
  });

  it('shares the price_unavailable dedupe with the price preview', async () => {
    mockFetchPrice.mockRejectedValue(
      new PriceUnavailableError('2025-07-01', '2025-07-08')
    );

    mountStayPrice(document.createElement('div'), {
      apiUrl: 'https://api.bukazu.com/graphql',
      locale: 'en',
      portalCode: 'TEST',
      objectCode: 'HOUSE1',
      startsAt: '2025-07-01',
      endsAt: '2025-07-08',
      persons: 2
    });
    await flush();
    renderForm('2025-07-01', '2025-07-08');
    await flush();

    expect(mockFetchPrice).toHaveBeenCalledTimes(2);
    expect(mockTrackEvent).toHaveBeenCalledTimes(1);
  });
});
