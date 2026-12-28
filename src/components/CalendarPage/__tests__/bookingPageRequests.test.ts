import { mountStayPrice } from '../PriceField/priceView';
import { mountBookingPage, type BookingPageProps } from '../bookingPageView';
import { TrackEvent } from '../../../_lib/Tracking';
import { fetchPrice, PriceUnavailableError } from '../../../_lib/price';
import { resetTrackOnce } from '../../../_lib/track_once';
import type { BookingType } from '../calender_types';
import type { BookingFormProps, Pitch } from '../bookingFormView';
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

jest.mock('../bookingFormView', () => ({
  createBookingStore: () => ({ session: { booked: () => false } }),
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
let view: ReturnType<typeof mountBookingPage> | null = null;
const mockDispatch = jest.fn();

/** Mounts the page the first time and gives it new props after that. */
function show(objectCode: string, stay: BookingType, pitch: Pitch | null) {
  const props: BookingPageProps = {
    portalSite: {} as BookingPageProps['portalSite'],
    config: {
      locale: 'en',
      portalCode: 'TEST',
      objectCode,
      apiUrl: 'https://api.example.com'
    },
    currency: 'EUR',
    booking: stay,
    dispatch: mockDispatch,
    pitch
  };
  if (view) view.update(props);
  else view = mountBookingPage(container, props);
}

function leave() {
  view?.destroy();
  view = null;
}

function renderForm(arrival: string, departure: string) {
  show(
    'HOUSE1',
    {
      selectedDate: null,
      arrivalDate: day(arrival),
      departureDate: day(departure),
      bookingStarted: true,
      persons: 2
    },
    null
  );
}

const flush = () => new Promise((resolve) => setTimeout(resolve));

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
});

afterEach(() => {
  leave();
  container.remove();
});

async function render(
  state: BookingType = booking,
  pitch: Pitch | null = null
) {
  show('H1', state, pitch);
  await flush();
}

describe('mountBookingPage requests', () => {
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

    answer(priceResponse());
    await flush();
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
    back!.click();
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
    resolveFirst(priceResponse());
    rejectSecond(new Error('down'));
    await flush();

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
    leave();
    await render();
    expect(container.textContent).toContain('something went wrong');
  });
});

describe('mountBookingPage tracking', () => {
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
