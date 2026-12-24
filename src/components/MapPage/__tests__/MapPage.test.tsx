import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MapPage from '../MapPage';
import { mountMapView } from '../mapView';
import { AppContext } from '../../AppContext';
import { CurrencyProvider } from '../../CurrencyContext';

jest.mock('../mapView', () => ({ mountMapView: jest.fn() }));

const mockSeen = jest.fn();
jest.mock('../../CalendarPage/BookingForm', () => () => {
  const { useContext } = jest.requireActual('react');
  const calendar = jest.requireActual(
    '../../CalendarPage/CalendarParts/CalendarContext'
  );
  const { AppContext } = jest.requireActual('../../AppContext');
  const { PitchContext } = jest.requireActual(
    '../../CalendarPage/PitchContext'
  );
  const dispatch = useContext(calendar.CalendarContextDispatch);
  mockSeen({
    ...useContext(calendar.CalendarContext),
    objectCode: useContext(AppContext).objectCode,
    pitch: useContext(PitchContext)
  });
  return (
    <button className="back" onClick={() => dispatch({ type: 'return' })}>
      back
    </button>
  );
});

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const view = {
  setCurrency: jest.fn(),
  refresh: jest.fn(),
  destroy: jest.fn()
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
        <AppContext.Provider value={app}>
          <CurrencyProvider
            currencies={{
              multi_currency: true,
              default: 'EUR',
              allowed: ['EUR', 'GBP']
            }}
          >
            <MapPage portalSite={{} as never} />
          </CurrencyProvider>
        </AppContext.Provider>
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
      objectCode: 'B',
      pitch: { instanceId: 3, name: 'Pitch 3' },
      persons: 4,
      bookingStarted: true,
      arrivalDate: { date: '2027-07-01', arrival: true, min_nights: 7 },
      departureDate: { date: '2027-07-08', departure: true }
    });

    act(() => (container.querySelector('.back') as HTMLElement).click());
    expect(map.hidden).toBe(false);
    expect(container.querySelector('.back')).toBeNull();
    expect(view.refresh).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    expect(view.destroy).toHaveBeenCalled();
  });
});
