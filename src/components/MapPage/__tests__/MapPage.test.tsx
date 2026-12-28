import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MapPage from '../MapPage';
import { mountMapView } from '../mapView';
import type { BookingPageProps } from '../../CalendarPage/bookingPageView';

jest.mock('../mapView', () => ({ mountMapView: jest.fn() }));

const mockSeen = jest.fn();
jest.mock('../../CalendarPage/bookingPageView', () => ({
  mountBookingPage: (node: HTMLElement, props: BookingPageProps) => {
    mockSeen(props);
    node.innerHTML = '<button class="back">back</button>';
    node
      .querySelector('button')!
      .addEventListener('click', () => props.dispatch({ type: 'return' }));
    return { update: mockSeen, destroy: () => node.replaceChildren() };
  }
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const view = {
  setCurrency: jest.fn(),
  refresh: jest.fn(),
  destroy: jest.fn(),
  getChoice: jest.fn()
};

describe('MapPage', () => {
  it('books the picked pitch and returns to the map', () => {
    (mountMapView as jest.Mock).mockReturnValue(view);
    const container = document.createElement('div');
    const root = createRoot(container);
    const app = {
      portalCode: 'P',
      objectCode: 'A',
      apiUrl: 'https://a.test',
      locale: 'en' as const
    };

    act(() =>
      root.render(
        <MapPage
          portalSite={{} as never}
          config={app}
          currency={{
            currency: 'EUR',
            setCurrency: jest.fn(),
            allowed: ['EUR', 'GBP'],
            multiCurrency: true
          }}
        />
      )
    );

    const [, options] = (mountMapView as jest.Mock).mock.calls[0];
    expect(options.objectCode).toBe('A');
    expect(options.config).toEqual({
      apiUrl: 'https://a.test',
      portalCode: 'P',
      locale: 'en'
    });
    expect(view.setCurrency).toHaveBeenCalledWith('EUR');
    expect(container.querySelector('select')).not.toBeNull();

    act(() =>
      options.onBook({
        objectCode: 'B',
        instanceId: 3,
        name: 'Pitch 3',
        houseType: 'camping_place',
        arrival: '2027-07-01',
        departure: '2027-07-08',
        persons: 4
      })
    );

    const map = container.querySelector('.bu-map')!.parentElement!;
    expect(map.hidden).toBe(true);
    expect(mockSeen.mock.calls.at(-1)![0]).toMatchObject({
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
        arrivalDate: { date: '2027-07-01', arrival: true, min_nights: 7 },
        departureDate: { date: '2027-07-08', departure: true }
      }
    });

    act(() => (container.querySelector('.back') as HTMLElement).click());
    expect(map.hidden).toBe(false);
    expect(container.querySelector('.back')).toBeNull();
    expect(view.refresh).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    expect(view.destroy).toHaveBeenCalled();
  });
});

describe('MapPage in another language', () => {
  it('keeps the booking and the choice on the map', () => {
    jest.clearAllMocks();
    const choice = { arrival: '2027-07-01' };
    view.getChoice.mockReturnValue(choice);
    (mountMapView as jest.Mock).mockReturnValue(view);
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (locale: 'en' | 'nl', objectCode = 'A') =>
      act(() =>
        root.render(
          <MapPage
            portalSite={{} as never}
            config={{
              portalCode: 'P',
              objectCode,
              apiUrl: 'https://a.test',
              locale
            }}
            currency={{
              currency: 'EUR',
              setCurrency: jest.fn(),
              allowed: ['EUR'],
              multiCurrency: false
            }}
          />
        )
      );
    const options = () => (mountMapView as jest.Mock).mock.lastCall![1];

    render('en');
    act(() =>
      options().onBook({
        objectCode: 'B',
        instanceId: 3,
        name: 'Pitch 3',
        houseType: 'camping_place',
        arrival: '2027-07-01',
        departure: '2027-07-08',
        persons: 4
      })
    );

    render('nl');
    expect(options().choice).toBe(choice);
    expect(container.querySelector('.back')).not.toBeNull();
    expect(mockSeen.mock.lastCall![0].config.locale).toBe('nl');

    // Another map starts empty.
    render('nl', 'C');
    expect(options().choice).toBeUndefined();
    expect(container.querySelector('.back')).toBeNull();
    act(() => root.unmount());
  });
});
