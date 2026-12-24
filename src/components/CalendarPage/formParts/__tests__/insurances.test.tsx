import React, { useState } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Insurances } from '../insurances';
import { BookingFormContext } from '../../BookingFormContext';
import { setByString } from '../BookingHelpers';
import { HouseType } from '../../../../types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const baseHouse = {
  id: 1,
  code: 'TEST',
  name: 'Test House',
  house_type: 'house',
  persons: 4,
  max_nights: 14,
  cancel_insurance: true,
  babies_extra: 0
} as unknown as HouseType;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  (window as any).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
});

afterEach(() => {
  delete (window as any).__localeId__;
  act(() => {
    root.unmount();
  });
  container.remove();
});

/** Holds the form values so the chips can change cancel_insurance for real. */
function Harness({
  house,
  initial,
  adults,
  errors
}: {
  house: HouseType;
  initial: string;
  adults: number;
  errors: Record<string, string>;
}) {
  const [values, setValues] = useState<Record<string, unknown>>({
    cancel_insurance: initial,
    adults,
    children: 0,
    babies: 0
  });
  return (
    <BookingFormContext.Provider
      value={{
        values: values as any,
        errors,
        touched: {},
        isSubmitting: false,
        setFieldValue: (name, value) => {
          setValues((current) => setByString(current, name, value));
        },
        setFieldTouched: () => undefined
      }}
    >
      <Insurances house={house} values={values as any} />
    </BookingFormContext.Provider>
  );
}

function renderInsurances(
  housePatch: Partial<HouseType> = {},
  cancelInsuranceValue = '0',
  adults = 10,
  errors: Record<string, string> = {}
) {
  act(() => {
    root.render(
      <Harness
        house={{ ...baseHouse, ...housePatch }}
        initial={cancelInsuranceValue}
        adults={adults}
        errors={errors}
      />
    );
  });
}

const chips = () =>
  Array.from(container.querySelectorAll<HTMLButtonElement>('.bu-chip'));
const pressed = () =>
  chips()
    .filter((chip) => chip.getAttribute('aria-pressed') === 'true')
    .map((chip) => chip.textContent);
const hidden = () =>
  container.querySelector(
    'input[type="hidden"][name="cancel_insurance"]'
  ) as HTMLInputElement;

describe('Insurances – house.cancel_insurance is false', () => {
  it('does not render the insurances section', () => {
    renderInsurances({ cancel_insurance: false });
    expect(container.querySelector('#insurances')).toBeNull();
    expect(container.textContent).toBe('');
  });
});

describe('Insurances – house.cancel_insurance is true', () => {
  it('renders the section with its heading', () => {
    renderInsurances();
    expect(container.querySelector('#insurances')).not.toBeNull();
    expect(container.querySelector('h2')?.textContent).toBe('Insurances');
    expect(
      container.querySelector('#cancel_insurance_label')?.firstChild
        ?.textContent
    ).toBe('Cancellation insurance');
  });

  it('offers None, Standard and Group as chips, with None pressed by default', () => {
    renderInsurances();
    expect(chips().map((chip) => chip.textContent)).toEqual([
      'None',
      'Standard',
      'Group'
    ]);
    expect(pressed()).toEqual(['None']);
    expect(hidden().value).toBe('0');
    expect(
      container.querySelector('.bu-chips')?.getAttribute('aria-labelledby')
    ).toBe('cancel_insurance_label');
  });

  it('leaves every chip unpressed while nothing is chosen', () => {
    renderInsurances({}, '');
    expect(pressed()).toEqual([]);
    expect(hidden().value).toBe('');
  });

  it('renders the explanation behind the info button', () => {
    renderInsurances();
    const dialog = container.querySelector('dialog');
    expect(dialog?.open).toBe(false);
    act(() => {
      container.querySelector<HTMLButtonElement>('.info-button')?.click();
    });
    expect(dialog?.open).toBe(true);
    expect(dialog?.querySelector('h2')?.textContent).toContain(
      'Short-term Cancellation Insurance'
    );
  });

  it('does not ask for a date of birth without insurance', () => {
    renderInsurances({}, '0');
    expect(
      container.querySelector('[id="bukazu_form_extra_fields.date_of_birth"]')
    ).toBeNull();
    renderInsurances({}, '');
    expect(
      container.querySelector('[id="bukazu_form_extra_fields.date_of_birth"]')
    ).toBeNull();
  });

  it('asks for the date of birth once Standard is pressed and drops it on None', () => {
    renderInsurances();
    act(() => {
      chips()[1].click();
    });
    expect(pressed()).toEqual(['Standard']);
    expect(hidden().value).toBe('1');
    const dateField = container.querySelector(
      '[id="bukazu_form_extra_fields.date_of_birth"]'
    );
    expect(dateField?.querySelector('input')?.name).toBe(
      'extra_fields.date_of_birth'
    );
    expect(dateField?.querySelector('input')?.required).toBe(true);

    act(() => {
      chips()[0].click();
    });
    expect(pressed()).toEqual(['None']);
    expect(
      container.querySelector('[id="bukazu_form_extra_fields.date_of_birth"]')
    ).toBeNull();
  });

  it('explains when the group insurance applies', () => {
    renderInsurances();
    expect(container.querySelector('.bu-input-description')?.textContent).toBe(
      'Group insurance is for more than 4 families or more than 9 travel companions.'
    );
  });

  it('sends 2 and asks for the date of birth once Group is pressed', () => {
    renderInsurances();
    act(() => {
      chips()[2].click();
    });
    expect(pressed()).toEqual(['Group']);
    expect(hidden().value).toBe('2');
    expect(
      container.querySelector('[id="bukazu_form_extra_fields.date_of_birth"]')
    ).not.toBeNull();
  });

  it('disables Group for a party that is too small for it', () => {
    renderInsurances({}, '0', 4);
    expect(chips().map((chip) => chip.disabled)).toEqual([false, false, true]);
  });

  it('shows the group rule as an error when the party became too small', () => {
    renderInsurances({}, '2', 4, { cancel_insurance: 'too small' });
    expect(container.querySelector('.bu-error-message')?.textContent).toBe(
      'Group insurance is for more than 4 families or more than 9 travel companions.'
    );
  });

  it('shows the date of birth for the group insurance option as well', () => {
    renderInsurances({}, '2');
    expect(
      container.querySelector('[id="bukazu_form_extra_fields.date_of_birth"]')
    ).not.toBeNull();
  });

  it('keeps the chips and a half-entered date in place', () => {
    renderInsurances({}, '1');
    const [none, standard, group] = chips();
    standard.focus();
    const date = container.querySelector('input[type="date"]');
    act(() => {
      group.click();
    });
    expect(chips()).toEqual([none, standard, group]);
    expect(document.activeElement).toBe(standard);
    expect(container.querySelector('input[type="date"]')).toBe(date);
  });
});
