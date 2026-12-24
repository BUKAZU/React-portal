import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import DatePopover from '../DatePopover';
import { AppContext } from '../../AppContext';
import {
  CalendarContext,
  CalendarContextDispatch
} from '../CalendarParts/CalendarContext';
import type { DatePopoverProps } from '../datesView';
import type { BookingType } from '../calender_types';
import type { BuDate, HouseType } from '../../../types';

const mockMount = jest.fn();
const mockUpdate = jest.fn();
const mockDestroy = jest.fn();
jest.mock('../datesView', () => ({
  mountDatePopover: (...args: unknown[]) => mockMount(...args)
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const house = { house_type: 'house' } as HouseType;
const booking: BookingType = {
  selectedDate: new Date(2030, 5, 3),
  arrivalDate: { date: '2030-06-03' } as BuDate,
  departureDate: { date: '2030-06-10' } as BuDate,
  bookingStarted: true,
  persons: 2
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const dispatch = jest.fn();
const onClose = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockMount.mockImplementation((node: HTMLElement) => {
    node.textContent = 'popover';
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

function render(numberOfMonths = 2, state = booking) {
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
        <CalendarContextDispatch.Provider value={dispatch}>
          <CalendarContext.Provider value={state}>
            <DatePopover
              house={house}
              numberOfMonths={numberOfMonths}
              numberOfMonthsInARow={2}
              onClose={onClose}
            />
          </CalendarContext.Provider>
        </CalendarContextDispatch.Provider>
      </AppContext.Provider>
    );
  });
}

const lastProps = (): DatePopoverProps =>
  mockUpdate.mock.calls.at(-1)?.[0] ?? mockMount.mock.calls[0][1];

describe('DatePopover', () => {
  it('mounts the popover from the form stay and the config', () => {
    render();
    expect(container.textContent).toBe('popover');
    expect((container.firstElementChild as HTMLElement).style.display).toBe(
      'contents'
    );
    expect(mockMount.mock.calls[0][1]).toMatchObject({
      house,
      numberOfMonths: 2,
      numberOfMonthsInARow: 2,
      config: {
        apiUrl: 'https://api.example.com',
        locale: 'en',
        portalCode: 'portal',
        objectCode: 'house'
      },
      booking,
      onClose
    });
  });

  it('hands the applied dates to the calendar reducer', () => {
    render();
    const arrival = { date: '2030-07-05' } as BuDate;
    const departure = { date: '2030-07-12' } as BuDate;
    lastProps().onApply(arrival, departure);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'set_dates',
      arrivalDate: arrival,
      departureDate: departure
    });
  });

  it('passes new settings on, but not the form stay changing', () => {
    render();
    const updates = mockUpdate.mock.calls.length;
    render(2, { ...booking, persons: 3 });
    expect(mockUpdate).toHaveBeenCalledTimes(updates);
    render(3);
    expect(mockUpdate).toHaveBeenCalledTimes(updates + 1);
    expect(lastProps().numberOfMonths).toBe(3);
    expect(mockMount).toHaveBeenCalledTimes(1);
  });

  it('destroys the popover on unmount', () => {
    render();
    act(() => root.unmount());
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    act(() => {
      root = createRoot(container);
    });
  });
});
