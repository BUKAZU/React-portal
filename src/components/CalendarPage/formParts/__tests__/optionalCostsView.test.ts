import type { FormState } from '../formState';
import {
  mountOptionalCosts,
  type OptionalCost,
  type OptionalCostsProps
} from '../optionalCostsView';

const towels: OptionalCost = {
  id: 'towels',
  name: 'Towels',
  method: 'per_person',
  method_name: 'per person',
  amount: 5.5,
  max_available: 3
};
const cleaning: OptionalCost = {
  id: 'cleaning',
  name: 'Cleaning',
  method: 'per_stay',
  method_name: 'per stay',
  amount: 50,
  max_available: 1,
  description: 'We clean for you'
};

const form = (costs: Record<string, string>): FormState => ({
  values: { costs } as unknown as FormState['values'],
  errors: {},
  touched: {},
  setFieldValue: jest.fn()
});

function mount(patch: Partial<OptionalCostsProps> = {}) {
  const container = document.createElement('div');
  const props: OptionalCostsProps = {
    costs: [towels, cleaning],
    currency: 'EUR',
    form: form({ towels: '2', cleaning: '0' }),
    ...patch
  };
  const view = mountOptionalCosts(container, props);
  const prices = () =>
    Array.from(
      container.querySelectorAll('.bu-extra-price'),
      (node) => node.textContent
    );
  return { container, props, view, prices };
}

beforeEach(() => {
  window.__localeId__ = 'en';
});

describe('mountOptionalCosts', () => {
  it('shows and reports the choices', () => {
    const { container, props } = mount();
    const select = container.querySelector('select')!;
    expect(select.value).toBe('2');
    select.value = '3';
    select.dispatchEvent(new Event('change'));
    expect(props.form.setFieldValue).toHaveBeenCalledWith('costs[towels]', '3');

    const [no, yes] = container.querySelectorAll<HTMLButtonElement>(
      '.bu-segmented button'
    );
    expect(no.getAttribute('aria-pressed')).toBe('true');
    yes.click();
    expect(props.form.setFieldValue).toHaveBeenCalledWith(
      'costs[cleaning]',
      '1'
    );
  });

  it('leaves out a missing method name', () => {
    const { prices } = mount({ costs: [{ ...towels, method_name: null }] });
    expect(prices()).toEqual(['€5.50']);
  });

  it('keeps an open description when only the prices change', () => {
    const { container, props, view, prices } = mount();
    container.querySelector<HTMLButtonElement>('.info-button')!.click();
    const select = container.querySelector('select');
    view.update({
      ...props,
      costs: [{ ...towels, amount: 7 }, cleaning],
      currency: 'GBP'
    });
    expect(prices()).toEqual(['£7.00 per person', '£50.00 per stay']);
    expect(container.querySelector('dialog')?.open).toBe(true);
    expect(container.querySelector('select')).toBe(select);
  });

  it('builds the rows again for other extras', () => {
    const { container, props, view, prices } = mount();
    view.update({ ...props, costs: [{ ...towels, max_available: 5 }] });
    expect(prices()).toHaveLength(1);
    expect(container.querySelectorAll('option')).toHaveLength(6);
    view.update({ ...props, costs: [] });
    expect(container.childNodes).toHaveLength(0);
  });
});
