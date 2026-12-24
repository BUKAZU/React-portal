import {
  defaultPersons,
  mountStayBar,
  mountStayPrice,
  type StayBarProps,
  type StayPriceRequest
} from '../priceView';
import { PriceUnavailableError } from '../../../../_lib/price';
import { t } from '../../../../intl';
import { TrackEvent } from '../../../../_lib/Tracking';
import { resetTrackOnce } from '../../../../_lib/track_once';
import { deferred } from '../../../../__mocks__/articleFixtures';
import type { BuDate } from '../../../../types';

const mockFetchPrice = jest.fn();
jest.mock('../../../../_lib/price', () => ({
  ...jest.requireActual('../../../../_lib/price'),
  fetchPrice: (...args: unknown[]) => mockFetchPrice(...args)
}));
jest.mock('../../../../_lib/Tracking', () => ({
  ...jest.requireActual('../../../../_lib/Tracking'),
  TrackEvent: jest.fn()
}));

const mockTrackEvent = TrackEvent as jest.Mock;

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  jest.clearAllMocks();
  resetTrackOnce();
  mockFetchPrice.mockResolvedValue({ total_price: 1234.565, currency: 'eur' });
});

describe('mountStayPrice', () => {
  const request = (
    startsAt = '2030-06-03',
    endsAt = '2030-06-10',
    persons = 2
  ): StayPriceRequest => ({
    apiUrl: 'https://api.bukazu.com/graphql',
    locale: 'en',
    portalCode: 'TEST',
    objectCode: 'HOUSE1',
    startsAt,
    endsAt,
    persons,
    currency: 'EUR'
  });

  async function show(req = request()): Promise<HTMLElement> {
    const container = document.createElement('div');
    mountStayPrice(container, req);
    await settle();
    return container;
  }

  it('shows a spinner while loading', () => {
    mockFetchPrice.mockReturnValue(new Promise(() => undefined));
    const container = document.createElement('div');
    mountStayPrice(container, request());
    const box = container.firstElementChild as HTMLElement;
    expect(box.classList.contains('bu-stay-price-loading')).toBe(true);
    expect(box.classList.contains('price-overview--build')).toBe(true);
    expect(box.querySelector('svg')).not.toBeNull();
    expect(mockFetchPrice).toHaveBeenCalledWith(request());
  });

  it('shows the rounded total and the persons it is based on', async () => {
    const container = await show();
    const box = container.firstElementChild as HTMLElement;
    expect(box.className).toBe('price-overview--book bu-stay-price');
    expect(box.querySelector('.price.bu-stay-price-value')?.textContent).toBe(
      '€1,235.00'
    );
    expect(box.querySelector('.bu-stay-price-hint')?.textContent).toBe(
      'Based on 2 persons'
    );
  });

  it('explains when no price exists for the period', async () => {
    mockFetchPrice.mockRejectedValue(new PriceUnavailableError());
    const container = await show();
    expect(container.querySelector('.bu-stay-price-error')?.textContent).toBe(
      t('no_prices_available_for_period')
    );
  });

  it('shows the generic message on other failures', async () => {
    mockFetchPrice.mockRejectedValue(new Error('boom'));
    const container = await show();
    expect(container.querySelector('.bu-stay-price-error')?.textContent).toBe(
      t('something_went_wrong_please_try_again')
    );
    expect(mockTrackEvent).not.toHaveBeenCalled();
  });

  it('shows the generic message, untracked, when the price cannot be shown', async () => {
    mockFetchPrice.mockResolvedValue({ total_price: 10 });
    const container = await show();
    expect(container.querySelector('.bu-stay-price-error')?.textContent).toBe(
      t('something_went_wrong_please_try_again')
    );
    expect(mockTrackEvent).not.toHaveBeenCalled();
  });

  it('drops late responses once cancelled and empties the container', async () => {
    const success = deferred<unknown>();
    const failure = deferred<unknown>();
    const container = document.createElement('div');
    mockFetchPrice.mockReturnValueOnce(success.promise);
    mountStayPrice(container, request())();
    mockFetchPrice.mockReturnValueOnce(failure.promise);
    mountStayPrice(container, request())();
    success.resolve({ total_price: 1, currency: 'EUR' });
    failure.reject(new PriceUnavailableError());
    await settle();
    expect(container.childNodes).toHaveLength(0);
    expect(mockTrackEvent).not.toHaveBeenCalled();
  });

  describe('tracking', () => {
    it('tracks quote_shown once per stay and persons', async () => {
      await show();
      await show();
      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockTrackEvent).toHaveBeenCalledWith({
        house_code: 'HOUSE1',
        portal_code: 'TEST',
        locale: 'en',
        interaction_type: 'quote_shown',
        interaction_info: {
          arrival: '2030-06-03',
          departure: '2030-06-10',
          persons: 2,
          total_cents: 123457,
          currency: 'EUR'
        }
      });
    });

    it('tracks another quote when the persons change', async () => {
      await show(request('2030-08-01', '2030-08-08', 2));
      await show(request('2030-08-01', '2030-08-08', 4));
      expect(mockTrackEvent).toHaveBeenCalledTimes(2);
      expect(mockTrackEvent.mock.calls[1][0].interaction_info.persons).toBe(4);
    });

    it('tracks price_unavailable once per stay whatever the persons', async () => {
      mockFetchPrice.mockRejectedValue(new PriceUnavailableError());
      await show(request('2030-09-01', '2030-09-08', 2));
      await show(request('2030-09-01', '2030-09-08', 4));
      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockTrackEvent).toHaveBeenCalledWith({
        house_code: 'HOUSE1',
        portal_code: 'TEST',
        locale: 'en',
        interaction_type: 'price_unavailable',
        interaction_info: { arrival: '2030-09-01', departure: '2030-09-08' }
      });
    });
  });
});

describe('defaultPersons', () => {
  it('is two, or the capacity when that is lower', () => {
    expect(defaultPersons(6)).toBe(2);
    expect(defaultPersons(2)).toBe(2);
    expect(defaultPersons(1)).toBe(1);
  });
});

describe('mountStayBar', () => {
  const arrival: BuDate = {
    date: '2030-06-03',
    arrival: true,
    departure: false,
    min_nights: 7,
    max_nights: 14,
    special_offer: 0
  };
  const departure: BuDate = { ...arrival, date: '2030-06-10', departure: true };
  const onReset = jest.fn();
  const onStart = jest.fn();
  const setCurrency = jest.fn();

  function props(extra: Partial<StayBarProps> = {}): StayBarProps {
    return {
      house: { house_type: 'house', persons: 6 },
      arrivalDate: null,
      departureDate: null,
      config: {
        apiUrl: 'https://api.example.com',
        locale: 'en',
        portalCode: 'portal',
        objectCode: 'house'
      },
      currency: {
        currency: undefined,
        setCurrency,
        allowed: [],
        multiCurrency: false
      },
      onReset,
      onStart,
      ...extra
    };
  }

  let container: HTMLDivElement;
  beforeEach(() => {
    container = document.createElement('div');
    mockFetchPrice.mockReturnValue(new Promise(() => undefined));
  });

  const $ = <T extends Element>(selector: string) =>
    container.querySelector(selector) as T;
  const next = () => $<HTMLButtonElement>('.bu-stay-next');
  const persons = () => $<HTMLSelectElement>('select');
  const values = () => container.querySelectorAll('.bu-stay-slot-value');

  it('tells the visitor to pick in the calendar while nothing is chosen', () => {
    mountStayBar(container, props());
    expect($('.calendar--picker.bu-stay-bar')).not.toBeNull();
    expect(values()[0].textContent).toBe('Choose an arrival date');
    expect(values()[0].classList.contains('bu-empty')).toBe(true);
    expect(values()[1].textContent).toBe('—');
    expect(values()[1].classList.contains('bu-empty')).toBe(true);
    expect($('.bu-stay-price.bu-empty')?.textContent).toBe(
      '—The price follows your dates'
    );
    expect(mockFetchPrice).not.toHaveBeenCalled();
    expect(next().disabled).toBe(true);
    expect(next().querySelector('svg')).not.toBeNull();
    expect(persons().disabled).toBe(true);
    expect($('.bu-stay-arrow svg')).not.toBeNull();
    expect($('.bu-stay-clear')).toBeNull();
    expect($('.bu-stay-nights')).toBeNull();
    expect($('.bu-currency-selector')).toBeNull();
  });

  it('asks for the departure and shows the minimum stay after the arrival', () => {
    mountStayBar(container, props({ arrivalDate: arrival }));
    expect(values()[0].textContent).toContain('June 2030');
    expect(values()[0].classList.contains('bu-empty')).toBe(false);
    expect(values()[1].textContent).toBe('Select a departure date');
    expect($('.bu-stay-nights-empty')?.textContent).toBe('At least 7 nights');
    expect(next().disabled).toBe(true);
    next().click();
    expect(onStart).not.toHaveBeenCalled();

    $<HTMLButtonElement>('.bu-stay-clear').click();
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('shows nights, price and an enabled Next once both dates are chosen', () => {
    mountStayBar(
      container,
      props({ arrivalDate: arrival, departureDate: departure })
    );
    expect($('.bu-pill.bu-stay-nights')?.textContent).toBe('7 nights');
    expect($('.bu-stay-price-loading')).not.toBeNull();
    expect(mockFetchPrice).toHaveBeenCalledWith({
      apiUrl: 'https://api.example.com',
      locale: 'en',
      portalCode: 'portal',
      objectCode: 'house',
      startsAt: '2030-06-03',
      endsAt: '2030-06-10',
      persons: 2,
      currency: undefined
    });
    expect(persons().disabled).toBe(false);
    expect(persons().value).toBe('2');
    // createPersonsArray counts from 0 up to the house capacity
    expect(persons().querySelectorAll('option')).toHaveLength(7);
    expect(persons().options[3].textContent).toBe('3 persons');
    expect(next().disabled).toBe(false);
  });

  it('starts the booking with the chosen persons and refetches for them', () => {
    mountStayBar(
      container,
      props({ arrivalDate: arrival, departureDate: departure })
    );
    persons().value = '4';
    persons().dispatchEvent(new Event('change'));
    expect(mockFetchPrice).toHaveBeenCalledTimes(2);
    expect(mockFetchPrice.mock.calls[1][0]).toMatchObject({ persons: 4 });

    next().click();
    expect(onStart).toHaveBeenCalledWith(4);
  });

  it('keeps the persons and the pending price across updates', () => {
    const bar = mountStayBar(
      container,
      props({ arrivalDate: arrival, departureDate: departure })
    );
    persons().value = '3';
    persons().dispatchEvent(new Event('change'));
    bar.update(props({ arrivalDate: arrival, departureDate: departure }));
    expect(persons().value).toBe('3');
    expect(mockFetchPrice).toHaveBeenCalledTimes(2);
    expect($('.bu-stay-price-loading')).not.toBeNull();

    bar.update(
      props({
        arrivalDate: arrival,
        departureDate: departure,
        currency: {
          currency: 'USD',
          setCurrency,
          allowed: ['EUR', 'USD'],
          multiCurrency: true
        }
      })
    );
    expect(mockFetchPrice).toHaveBeenCalledTimes(3);
    expect(mockFetchPrice.mock.calls[2][0]).toMatchObject({
      currency: 'USD',
      persons: 3
    });
    expect($<HTMLSelectElement>('#bu-currency').value).toBe('USD');
  });

  it('goes back to the empty price when the dates are cleared', () => {
    const bar = mountStayBar(
      container,
      props({ arrivalDate: arrival, departureDate: departure })
    );
    bar.update(props());
    expect($('.bu-stay-price.bu-empty')).not.toBeNull();
    bar.update(props());
    expect($('.bu-stay-price.bu-empty')).not.toBeNull();
  });

  it('defaults persons to the house capacity when that is below two', () => {
    mountStayBar(
      container,
      props({ house: { house_type: 'house', persons: 1 } })
    );
    expect(persons().value).toBe('1');
  });

  it('cancels the price and empties the container when destroyed', async () => {
    mockFetchPrice.mockResolvedValue({ total_price: 1, currency: 'EUR' });
    const bar = mountStayBar(
      container,
      props({ arrivalDate: arrival, departureDate: departure })
    );
    bar.destroy();
    await settle();
    expect(container.childNodes).toHaveLength(0);
    expect(mockTrackEvent).not.toHaveBeenCalled();
    bar.destroy();

    const empty = mountStayBar(container, props());
    empty.destroy();
    expect(container.childNodes).toHaveLength(0);
  });
});
