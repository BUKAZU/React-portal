import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import PriceField from '..';
import { AppContext } from '../../../AppContext';
import { CurrencyContext } from '../../../CurrencyContext';
import {
  CalendarContext,
  CalendarContextDispatch
} from '../../CalendarParts/CalendarContext';
import type { StayBarProps } from '../priceView';
import type { BookingType } from '../../calender_types';
import type { BuDate, HouseType } from '../../../../types';

const mockMountStayBar = jest.fn();
const mockUpdate = jest.fn();
const mockDestroy = jest.fn();
jest.mock('../priceView', () => ({
  mountStayBar: (...args: unknown[]) => mockMountStayBar(...args)
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const house = { house_type: 'house', persons: 6 } as HouseType;
const arrival = { date: '2030-06-03' } as BuDate;
const idle: BookingType = {
  selectedDate: null,
  arrivalDate: null,
  departureDate: null,
  bookingStarted: false,
  persons: 2
};
const currency = {
  currency: 'EUR',
  setCurrency: () => undefined,
  allowed: ['EUR'],
  multiCurrency: false
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const dispatch = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockMountStayBar.mockImplementation((node: HTMLElement) => {
    node.textContent = 'bar';
    return { update: mockUpdate, destroy: mockDestroy };
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(state: BookingType, value = currency) {
  act(() => {
    root.render(
      <AppContext.Provider
        value={{
          locale: 'en',
          portalCode: 'portal',
          objectCode: 'house',
          apiUrl: 'https://api.example.com'
        }}
      >
        <CurrencyContext.Provider value={value}>
          <CalendarContextDispatch.Provider value={dispatch}>
            <CalendarContext.Provider value={state}>
              <PriceField house={house} />
            </CalendarContext.Provider>
          </CalendarContextDispatch.Provider>
        </CurrencyContext.Provider>
      </AppContext.Provider>
    );
  });
}

const lastProps = (): StayBarProps =>
  mockUpdate.mock.calls.at(-1)?.[0] ?? mockMountStayBar.mock.calls[0][1];

describe('PriceField', () => {
  it('mounts the stay bar with the calendar state, config and currency', () => {
    render(idle);
    expect(container.textContent).toBe('bar');
    expect((container.firstElementChild as HTMLElement).style.display).toBe(
      'contents'
    );
    expect(mockMountStayBar).toHaveBeenCalledTimes(1);
    expect(mockMountStayBar.mock.calls[0][1]).toMatchObject({
      house,
      arrivalDate: null,
      departureDate: null,
      config: {
        apiUrl: 'https://api.example.com',
        locale: 'en',
        portalCode: 'portal',
        objectCode: 'house'
      },
      currency
    });
  });

  it('sends the bar actions to the calendar reducer', () => {
    render(idle);
    lastProps().onReset();
    lastProps().onStart(4);
    expect(dispatch).toHaveBeenNthCalledWith(1, { type: 'reset' });
    expect(dispatch).toHaveBeenNthCalledWith(2, { type: 'start', persons: 4 });
  });

  it('updates the bar when the dates or currency change, not on hover', () => {
    render(idle);
    const updates = mockUpdate.mock.calls.length;
    render({ ...idle, hoverDate: new Date(2030, 5, 5), hoverValid: true });
    expect(mockUpdate).toHaveBeenCalledTimes(updates);

    render({ ...idle, arrivalDate: arrival });
    expect(mockUpdate).toHaveBeenCalledTimes(updates + 1);
    expect(lastProps().arrivalDate).toBe(arrival);

    const usd = { ...currency, currency: 'USD' };
    render({ ...idle, arrivalDate: arrival }, usd);
    expect(lastProps().currency).toBe(usd);
    expect(mockMountStayBar).toHaveBeenCalledTimes(1);
  });

  it('destroys the bar on unmount', () => {
    render(idle);
    act(() => root.unmount());
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    act(() => {
      root = createRoot(container);
    });
  });
});
