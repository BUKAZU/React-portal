import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import DateStrip from '../DateStrip';
import { CalendarContext } from '../CalendarParts/CalendarContext';
import type { BookingType } from '../calender_types';
import type { BuDate } from '../../../types';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const arrival = { date: '2030-06-03', min_nights: 7 } as BuDate;
const departure = { date: '2030-06-10' } as BuDate;
const booking: BookingType = {
  selectedDate: new Date(2030, 5, 3),
  arrivalDate: arrival,
  departureDate: departure,
  bookingStarted: true,
  persons: 2
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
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

function render(state: BookingType, persons = 4, onChange = jest.fn()) {
  act(() => {
    root.render(
      <CalendarContext.Provider value={state}>
        <DateStrip
          house={{ house_type: 'house' }}
          persons={persons}
          onChange={onChange}
        />
      </CalendarContext.Provider>
    );
  });
  return onChange;
}

describe('DateStrip', () => {
  it('renders the plain strip for the stay and wires the change handler', () => {
    const onChange = render(booking);
    expect(container.querySelectorAll('.bu-date-pill')).toHaveLength(2);
    expect(container.querySelectorAll('.bu-pill')[1].textContent).toBe(
      '4 persons'
    );
    act(() =>
      (container.querySelector('.bu-date-strip-change') as HTMLElement).click()
    );
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('redraws when the persons change and is empty without both dates', () => {
    render(booking, 4);
    render(booking, 5);
    expect(container.querySelectorAll('.bu-pill')[1].textContent).toBe(
      '5 persons'
    );
    render({ ...booking, departureDate: null });
    expect(container.querySelector('.bu-date-strip')).toBeNull();
    expect((container.firstElementChild as HTMLElement).innerHTML).toBe('');
  });
});
