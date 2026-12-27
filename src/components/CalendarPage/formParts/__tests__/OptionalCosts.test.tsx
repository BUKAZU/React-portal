import React, { useState } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { mountOptionalCosts } from '../optionalCostsView';
import PlainViewHost from '../../../PlainViewHost';
import { setByString } from '../BookingHelpers';
import type { FormState } from '../formState';
import type { PossibleValues } from '../form_types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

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

const emptyForm: FormState = {
  values: { costs: {} } as unknown as PossibleValues,
  errors: {},
  touched: {},
  setFieldValue: () => undefined
};

function renderOptionalCosts(costs: any[]) {
  act(() => {
    root.render(
      <PlainViewHost
        mount={mountOptionalCosts}
        props={{ costs: costs, form: emptyForm, currency: 'EUR' }}
      />
    );
  });
}

const baseCost = {
  id: 'towels',
  name: 'Towels',
  method: 'per_person',
  method_name: 'per person',
  amount: 5.5,
  max_available: 3,
  description: ''
};

describe('OptionalCosts – empty list', () => {
  it('renders nothing when costs array is empty', () => {
    renderOptionalCosts([]);
    expect(container.querySelector('.form-section')).toBeNull();
  });

  it('renders no form rows when all costs are excluded by method', () => {
    renderOptionalCosts([
      { ...baseCost, method: 'none' },
      { ...baseCost, method: 'total' }
    ]);
    expect(container.querySelectorAll('.form-row')).toHaveLength(0);
  });

  it('renders no form rows when all costs have max_available 0', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 0 }]);
    expect(container.querySelectorAll('.form-row')).toHaveLength(0);
  });
});

describe('OptionalCosts – section heading', () => {
  it('renders the "Extra options" heading', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 1 }]);
    const heading = container.querySelector('h2');
    expect(heading?.textContent).toBe('Extra options');
  });
});

describe('OptionalCosts – costs with max_available = 1', () => {
  it('renders a No / Yes toggle for a cost with max_available = 1', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 1 }]);
    expect(container.querySelectorAll('select')).toHaveLength(0);
    const buttons = container.querySelectorAll('.bu-segmented button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].textContent).toBe('No');
    expect(buttons[1].textContent).toBe('Yes');
    expect(
      container.querySelector('.bu-segmented')?.getAttribute('aria-labelledby')
    ).toBe('bu_cost_towels');
    expect(container.querySelector('label')?.id).toBe('bu_cost_towels');
  });

  it('keeps the chosen answer in a hidden costs field', () => {
    function Harness() {
      const [values, setValues] = useState<Record<string, unknown>>({
        costs: { towels: '0' }
      });
      return (
        <PlainViewHost
          mount={mountOptionalCosts}
          props={{
            costs: [{ ...baseCost, max_available: 1 }],
            form: {
              values: values as any,
              errors: {},
              touched: {},
              setFieldValue: (name, value) =>
                setValues((current) => setByString(current, name, value))
            },
            currency: 'EUR'
          }}
        />
      );
    }
    act(() => {
      root.render(<Harness />);
    });
    const buttons = container.querySelectorAll<HTMLButtonElement>(
      '.bu-segmented button'
    );
    const hidden = () =>
      container.querySelector(
        'input[type="hidden"][name="costs[towels]"]'
      ) as HTMLInputElement;
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    expect(hidden().value).toBe('0');
    act(() => {
      buttons[1].click();
    });
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
    expect(hidden().value).toBe('1');
    // Updated in place, so the pressed button keeps the focus.
    expect(container.querySelectorAll('.bu-segmented button')[1]).toBe(
      buttons[1]
    );
  });

  it('renders the cost label', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 1 }]);
    const label = container.querySelector('label');
    expect(label?.textContent).toBe('Towels');
  });

  it('renders the cost amount formatted to 2 decimal places', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 1 }]);
    expect(container.textContent).toContain('5.50');
  });

  it('renders the method_name after the amount', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 1 }]);
    expect(container.textContent).toContain('per person');
  });
});

describe('OptionalCosts – costs with max_available > 1', () => {
  it('renders a numeric select for a cost with max_available = 3', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 3 }]);
    const selects = container.querySelectorAll('select');
    expect(selects).toHaveLength(1);
  });

  it('renders 0..max_available options for a multi-quantity cost', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 3 }]);
    const options = container.querySelectorAll('select option');
    // createPersonsArray(3) returns [0, 1, 2, 3] → 4 options
    expect(options).toHaveLength(4);
    expect(options[0].value).toBe('0');
    expect(options[3].value).toBe('3');
  });
});

describe('OptionalCosts – choosing a quantity', () => {
  it('reports the quantity under the path of the cost', () => {
    const setFieldValue = jest.fn();
    act(() => {
      root.render(
        <PlainViewHost
          mount={mountOptionalCosts}
          props={{
            costs: [baseCost],
            currency: 'GBP',
            form: {
              values: {
                costs: { towels: '1' }
              } as unknown as PossibleValues,
              errors: {},
              touched: {},
              setFieldValue
            }
          }}
        />
      );
    });
    const select = container.querySelector('select')!;
    expect(select.value).toBe('1');
    expect(container.textContent).toContain('£5.50 per person');
    select.value = '2';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(setFieldValue).toHaveBeenCalledWith('costs[towels]', '2');
  });
});

describe('OptionalCosts – description modal', () => {
  it('renders a modal button when a description is provided', () => {
    renderOptionalCosts([
      { ...baseCost, max_available: 1, description: 'Includes 2 towels' }
    ]);
    expect(container.querySelector('.info-button')).not.toBeNull();
  });

  it('does not render a modal button when description is empty', () => {
    renderOptionalCosts([{ ...baseCost, max_available: 1, description: '' }]);
    expect(container.querySelector('.info-button')).toBeNull();
  });

  it('shows the description in a dialog', () => {
    renderOptionalCosts([
      {
        ...baseCost,
        max_available: 1,
        description: 'Includes 2 fresh towels per person'
      }
    ]);
    act(() => {
      container.querySelector<HTMLButtonElement>('.info-button')?.click();
    });
    expect(container.querySelector('dialog')?.open).toBe(true);
    expect(container.querySelector('dialog p')?.textContent).toBe(
      'Includes 2 fresh towels per person'
    );
  });
});

describe('OptionalCosts – excluded rows', () => {
  it('excludes a cost with method "none" even when max_available > 0', () => {
    renderOptionalCosts([{ ...baseCost, method: 'none', max_available: 2 }]);
    expect(container.querySelectorAll('.form-row')).toHaveLength(0);
  });

  it('excludes a cost with method "total" even when max_available > 0', () => {
    renderOptionalCosts([{ ...baseCost, method: 'total', max_available: 2 }]);
    expect(container.querySelectorAll('.form-row')).toHaveLength(0);
  });

  it('renders only eligible costs when mixed with excluded ones', () => {
    renderOptionalCosts([
      { ...baseCost, id: 'excl', method: 'none', max_available: 1 },
      {
        ...baseCost,
        id: 'incl',
        name: 'Bed linen',
        method: 'per_stay',
        max_available: 1
      }
    ]);
    const labels = container.querySelectorAll('label');
    expect(labels).toHaveLength(1);
    expect(labels[0].textContent).toBe('Bed linen');
  });
});
