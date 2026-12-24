import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import AssistanceMessage from '../AssistanceMessage';
import { CalendarContext } from '../../CalendarParts/CalendarContext';
import type { BookingType } from '../../calender_types';
import type { BuDate, HouseType } from '../../../../types';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const idle: BookingType = {
  selectedDate: null,
  arrivalDate: null,
  departureDate: null,
  bookingStarted: false,
  persons: 2
};
const arrival = { date: '2030-06-03', min_nights: 7 } as BuDate;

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

function render(state: BookingType) {
  act(() => {
    root.render(
      <CalendarContext.Provider value={state}>
        <AssistanceMessage house={{ house_type: 'house' } as HouseType} />
      </CalendarContext.Provider>
    );
  });
}

describe('AssistanceMessage', () => {
  it('keeps one status element and updates its text as dates are chosen', () => {
    render(idle);
    const status = container.querySelector('[role="status"]');
    expect(status?.textContent).toBe('Choose an arrival date');

    render({ ...idle, arrivalDate: arrival });
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(container.querySelector('[role="status"]')).toBe(status);
    expect(status?.textContent).toContain('Select a departure date');
    expect(status?.textContent).toContain('At least 7 nights');
  });
});
