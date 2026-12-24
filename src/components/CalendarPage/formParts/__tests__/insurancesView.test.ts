import type { FormState } from '../formState';
import { mountInsurances, type InsurancesProps } from '../insurancesView';

function form(
  cancel_insurance: string,
  patch: Partial<FormState> = {}
): FormState {
  return {
    values: {
      cancel_insurance,
      adults: 5,
      children: 0,
      babies: 0,
      extra_fields: { date_of_birth: '1990-05-01' }
    } as unknown as FormState['values'],
    errors: {},
    touched: {},
    setFieldValue: jest.fn(),
    ...patch
  };
}

function mount(patch: Partial<InsurancesProps> = {}) {
  const container = document.createElement('div');
  const props: InsurancesProps = {
    house: { cancel_insurance: true },
    locale: 'en',
    form: form('0'),
    ...patch
  };
  const view = mountInsurances(container, props);
  const chips = () =>
    Array.from(container.querySelectorAll<HTMLButtonElement>('.bu-chip'));
  const date = () =>
    container.querySelector<HTMLInputElement>('input[type="date"]');
  return { container, props, view, chips, date };
}

beforeEach(() => {
  window.__localeId__ = 'en';
});

describe('mountInsurances', () => {
  it('is empty until the house offers the insurance', () => {
    const { container, props, view } = mount({
      house: { cancel_insurance: false }
    });
    expect(container.childNodes).toHaveLength(0);
    view.update({ ...props, house: { cancel_insurance: true } });
    expect(container.querySelector('#insurances')).not.toBeNull();
  });

  it('reports the pressed chip', () => {
    const state = form('0');
    const { chips } = mount({ form: state });
    chips()[1].click();
    expect(state.setFieldValue).toHaveBeenCalledWith('cancel_insurance', '1');
  });

  it('asks for the date of birth only with an insurance', () => {
    const { props, view, chips, date } = mount();
    const [none, standard] = chips();
    expect(date()).toBeNull();

    view.update({ ...props, form: form('1') });
    const input = date();
    expect(input?.value).toBe('1990-05-01');
    expect(standard.getAttribute('aria-pressed')).toBe('true');
    expect(chips()[0]).toBe(none);

    view.update({ ...props, form: form('2') });
    expect(date()).toBe(input);
    view.update({ ...props, form: form('0') });
    expect(date()).toBeNull();
  });

  it('shows the group rule as an error when the form has one', () => {
    const { container } = mount({
      form: form('2', { errors: { cancel_insurance: 'too small' } })
    });
    expect(container.querySelector('.bu-error-message')).not.toBeNull();
  });
});
