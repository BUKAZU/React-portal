import * as intl from '../../../intl';
import type { LocaleType } from '../../../types';
import type { BookingPageProps } from '../../CalendarPage/bookingPageView';
import { reportError } from '../../../_lib/sentry';
import { mountMapPage, type MapPageProps } from '../mapPageView';
import type { MapViewOptions } from '../mapView';

jest.mock('../../../intl', () => {
  const actual = jest.requireActual('../../../intl');
  return { ...actual, t: jest.fn(actual.t) };
});
jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));

// The map and the form have tests of their own; here they only show which one
// is on.
const mockMap = {
  mount: jest.fn(),
  setCurrency: jest.fn(),
  refresh: jest.fn(),
  destroy: jest.fn()
};
jest.mock('../mapView', () => ({
  mountMapView: (node: HTMLElement, options: unknown) => {
    mockMap.mount(node, options);
    return mockMap;
  }
}));

const mockForm = { mount: jest.fn(), update: jest.fn(), destroy: jest.fn() };
jest.mock('../../CalendarPage/bookingPageView', () => ({
  mountBookingPage: (node: HTMLElement, props: unknown) => {
    mockForm.mount(node, props);
    node.innerHTML = '<form></form>';
    return {
      update: mockForm.update,
      destroy: () => {
        mockForm.destroy();
        node.replaceChildren();
      }
    };
  }
}));

const setCurrency = jest.fn();

const pageProps = ({
  objectCode = 'A',
  locale = 'en' as LocaleType,
  currency = 'EUR'
} = {}): MapPageProps => ({
  portalSite: {} as MapPageProps['portalSite'],
  config: { portalCode: 'P', objectCode, apiUrl: 'https://a.test', locale },
  currency: {
    currency,
    setCurrency,
    allowed: ['EUR', 'GBP'],
    multiCurrency: true
  }
});

let container: HTMLElement;
let page: ReturnType<typeof mountMapPage>;

const mapNode = () => container.querySelector<HTMLElement>('.bu-map')!;
const mapScreen = () => mapNode().parentElement!;
const form = () => container.querySelector('form');
const mapOptions = () => mockMap.mount.mock.lastCall![1] as MapViewOptions;
const formProps = () => mockForm.mount.mock.lastCall![1] as BookingPageProps;
const updatedFormProps = () =>
  mockForm.update.mock.lastCall![0] as BookingPageProps;

const pickPitch = () =>
  mapOptions().onBook({
    objectCode: 'B',
    instanceId: 3,
    name: 'Pitch 3',
    houseType: 'camping_place',
    arrival: '2027-07-01',
    departure: '2027-07-08',
    persons: 4
  });

beforeEach(() => {
  jest.clearAllMocks();
  container = document.createElement('div');
  page = mountMapPage(container, pageProps());
});

describe('the map', () => {
  it('shows the map in the chosen currency', () => {
    expect(mockMap.mount).toHaveBeenCalledTimes(1);
    expect(mockMap.mount.mock.lastCall![0]).toBe(mapNode());
    expect(mapOptions()).toMatchObject({
      objectCode: 'A',
      config: { apiUrl: 'https://a.test', portalCode: 'P', locale: 'en' }
    });
    expect(mockMap.setCurrency).toHaveBeenLastCalledWith('EUR');
    expect(mapScreen().hidden).toBe(false);
    expect(form()).toBeNull();
  });

  it('takes another currency without building the map again', () => {
    const select = container.querySelector('select')!;
    select.value = 'GBP';
    select.dispatchEvent(new Event('change'));
    expect(setCurrency).toHaveBeenCalledWith('GBP');

    page.update(pageProps({ currency: 'GBP' }));

    expect(container.querySelector('select')).toBe(select);
    expect(select.value).toBe('GBP');
    expect(mockMap.setCurrency).toHaveBeenLastCalledWith('GBP');
    expect(mockMap.mount).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['language', { locale: 'nl' as LocaleType }],
    ['accommodation', { objectCode: 'C' }]
  ])('builds the map again for another %s', (_name, change) => {
    const node = mapNode();
    page.update(pageProps(change));

    expect(mockMap.destroy).toHaveBeenCalledTimes(1);
    expect(mockMap.mount).toHaveBeenCalledTimes(2);
    // The map finds what the visitor chose by its element.
    expect(mockMap.mount.mock.lastCall![0]).toBe(node);
    expect(mockMap.setCurrency).toHaveBeenCalledTimes(2);
  });
});

describe('booking a pitch', () => {
  beforeEach(pickPitch);

  it('shows the form for the picked stay and hides the map', () => {
    expect(mapScreen().hidden).toBe(true);
    expect(form()).not.toBeNull();
    expect(formProps()).toMatchObject({
      config: {
        apiUrl: 'https://a.test',
        locale: 'en',
        portalCode: 'P',
        objectCode: 'B'
      },
      currency: 'EUR',
      pitch: { instanceId: 3, name: 'Pitch 3' },
      booking: {
        selectedDate: new Date(2027, 6, 1),
        persons: 4,
        bookingStarted: true,
        arrivalDate: {
          date: '2027-07-01',
          arrival: true,
          departure: false,
          min_nights: 7,
          max_nights: 7
        },
        departureDate: { date: '2027-07-08', arrival: false, departure: true }
      }
    });
  });

  it.each(['return', 'reset'] as const)(
    'goes back to the map on %s and asks again what is free',
    (type) => {
      formProps().dispatch({ type });

      expect(mapScreen().hidden).toBe(false);
      expect(form()).toBeNull();
      expect(mockForm.destroy).toHaveBeenCalledTimes(1);
      expect(mockMap.refresh).toHaveBeenCalledTimes(1);
      expect(mockMap.mount).toHaveBeenCalledTimes(1);

      // The next pitch gets a form of its own.
      pickPitch();
      expect(mockForm.mount).toHaveBeenCalledTimes(2);
      expect(mapScreen().hidden).toBe(true);
    }
  );

  it('closes the form of an earlier pick', () => {
    pickPitch();

    expect(mockForm.mount).toHaveBeenCalledTimes(2);
    expect(mockForm.destroy).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('form')).toHaveLength(1);
    expect(mapScreen().hidden).toBe(true);
  });

  it('keeps the form when something else changes in the booking', () => {
    formProps().dispatch({ type: 'choose_persons', persons: 5 });

    expect(updatedFormProps().booking).toMatchObject({
      chosenPersons: 5,
      bookingStarted: true
    });
    expect(mockForm.destroy).not.toHaveBeenCalled();
    expect(mapScreen().hidden).toBe(true);
  });

  it('keeps the form in another language and currency', () => {
    page.update(pageProps({ locale: 'nl', currency: 'GBP' }));

    expect(mockForm.mount).toHaveBeenCalledTimes(1);
    expect(mockForm.destroy).not.toHaveBeenCalled();
    expect(updatedFormProps()).toMatchObject({
      config: { locale: 'nl', objectCode: 'B' },
      currency: 'GBP',
      booking: { persons: 4 }
    });
    expect(mapScreen().hidden).toBe(true);
  });

  it('closes the form for another map', () => {
    page.update(pageProps({ objectCode: 'C' }));

    expect(form()).toBeNull();
    expect(mapScreen().hidden).toBe(false);
    expect(mapOptions().objectCode).toBe('C');
    expect(mockForm.update).not.toHaveBeenCalled();
  });
});

describe('a form that does not open', () => {
  const error = new Error('broken form');
  const alert = () => container.querySelector('[role="alert"]');

  beforeEach(() => {
    mockForm.mount.mockImplementationOnce(() => {
      throw error;
    });
    pickPitch();
  });

  it('is reported, and leaves the map there with a message', () => {
    expect(reportError).toHaveBeenCalledWith(error);
    expect(mapScreen().hidden).toBe(false);
    expect(alert()!.textContent).toMatch(/something went wrong/i);
  });

  it('has its message translated in another language', () => {
    jest.mocked(intl.t).mockImplementation((id) => `nl:${id}`);
    page.update(pageProps({ locale: 'nl' }));
    jest
      .mocked(intl.t)
      .mockImplementation(jest.requireActual('../../../intl').t);

    expect(alert()!.textContent).toBe(
      'nl:something_went_wrong_please_try_again'
    );
  });

  it('can be tried again', () => {
    pickPitch();

    expect(alert()).toBeNull();
    expect(form()).not.toBeNull();
    expect(mapScreen().hidden).toBe(true);
  });
});

describe('removing the page', () => {
  it('removes the map', () => {
    page.destroy();

    expect(mockMap.destroy).toHaveBeenCalledTimes(1);
    expect(mockForm.destroy).not.toHaveBeenCalled();
    expect(container.childNodes).toHaveLength(0);
  });

  it('removes the form as well', () => {
    pickPitch();
    page.destroy();

    expect(mockForm.destroy).toHaveBeenCalledTimes(1);
    expect(mockMap.destroy).toHaveBeenCalledTimes(1);
    expect(container.childNodes).toHaveLength(0);
  });
});
