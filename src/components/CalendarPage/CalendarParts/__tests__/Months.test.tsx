import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import Months from '../Months';
import Legend from '../Legend';
import { AppContext } from '../../../AppContext';
import { CalendarContext, CalendarContextDispatch } from '../CalendarContext';
import type { MonthsProps } from '../calendarView';
import type { BookingType } from '../../calender_types';
import type { HouseType } from '../../../../types';

const mockMountMonths = jest.fn();
const mockUpdate = jest.fn();
const mockDestroy = jest.fn();
jest.mock('../calendarView', () => ({
  ...jest.requireActual('../calendarView'),
  mountMonths: (...args: unknown[]) => mockMountMonths(...args)
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const house = { house_type: 'house', persons: 4 } as HouseType;
const idle: BookingType = {
  selectedDate: null,
  arrivalDate: null,
  departureDate: null,
  bookingStarted: false,
  persons: 2
};
const currentMonth = new Date(2030, 5, 1);

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const dispatch = jest.fn();

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  jest.clearAllMocks();
  mockMountMonths.mockImplementation((node: HTMLElement) => {
    node.textContent = 'months';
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

function render(
  booking: BookingType = idle,
  extra: Partial<React.ComponentProps<typeof Months>> = {}
) {
  act(() => {
    root.render(
      <AppContext.Provider
        value={{
          locale: 'nl',
          portalCode: 'portal',
          objectCode: 'house',
          apiUrl: 'https://api.example.com'
        }}
      >
        <CalendarContextDispatch.Provider value={dispatch}>
          <CalendarContext.Provider value={booking}>
            <Months
              house={house}
              numberOfMonths={2}
              numberOfMonthsInARow={2}
              currentMonth={currentMonth}
              {...extra}
            />
          </CalendarContext.Provider>
        </CalendarContextDispatch.Provider>
      </AppContext.Provider>
    );
  });
}

const lastProps = (): MonthsProps =>
  mockUpdate.mock.calls.at(-1)?.[0] ?? mockMountMonths.mock.calls[0][1];

describe('Months', () => {
  it('mounts the months grid with the calendar state and config', () => {
    const changeMonth = jest.fn();
    render(idle, { changeMonth });
    expect(container.textContent).toBe('months');
    expect((container.firstElementChild as HTMLElement).style.display).toBe(
      'contents'
    );
    expect(mockMountMonths).toHaveBeenCalledTimes(1);
    expect(mockMountMonths.mock.calls[0][1]).toMatchObject({
      house,
      numberOfMonths: 2,
      numberOfMonthsInARow: 2,
      currentMonth,
      config: {
        apiUrl: 'https://api.example.com',
        locale: 'nl',
        portalCode: 'portal',
        objectCode: 'house'
      },
      booking: idle,
      onChangeMonth: changeMonth
    });
  });

  it('sends clicks and hovers to the calendar reducer', () => {
    render();
    const day = { date: '2030-06-10' } as never;
    lastProps().onDayClick(day);
    lastProps().onHover(new Date(2030, 5, 10), true);
    lastProps().onUnhover();
    expect(dispatch.mock.calls).toEqual([
      [{ type: 'clicked', day, house }],
      [{ type: 'hover', date: new Date(2030, 5, 10), valid: true }],
      [{ type: 'unhover' }]
    ]);
  });

  it('updates the grid when the calendar state changes', () => {
    render();
    const updates = mockUpdate.mock.calls.length;
    const hovering = { ...idle, hoverDate: new Date(2030, 5, 5) };
    render(hovering);
    expect(mockUpdate).toHaveBeenCalledTimes(updates + 1);
    expect(lastProps().booking).toBe(hovering);
    render(hovering);
    expect(mockUpdate).toHaveBeenCalledTimes(updates + 1);
    expect(mockMountMonths).toHaveBeenCalledTimes(1);
  });

  it('destroys the grid on unmount', () => {
    render();
    act(() => root.unmount());
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    act(() => {
      root = createRoot(container);
    });
  });
});

describe('Legend', () => {
  it('renders the plain legend for the house type', () => {
    act(() => root.render(<Legend house={{ house_type: 'house' }} />));
    expect(container.querySelectorAll('.bu-legend-item')).toHaveLength(4);
    expect(container.textContent).toContain('Arrival date');
  });
});
