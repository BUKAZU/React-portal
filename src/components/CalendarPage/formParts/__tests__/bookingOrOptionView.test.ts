import type { FormState } from '../formState';
import { mountBookingOrOption } from '../bookingOrOptionView';

const form = (is_option: string, setFieldValue = jest.fn()): FormState => ({
  values: { is_option } as unknown as FormState['values'],
  errors: {},
  touched: {},
  setFieldValue
});

const checked = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input:checked')?.value;

describe('mountBookingOrOption', () => {
  it('checks the current choice and reports another one', () => {
    // A radio only reports its change while it is in the document.
    const container = document.body.appendChild(document.createElement('div'));
    const setFieldValue = jest.fn();
    const house = { allow_option: true };
    const view = mountBookingOrOption(container, {
      house,
      form: form('false', setFieldValue)
    });
    expect(checked(container)).toBe('false');

    const option = container.querySelector<HTMLInputElement>(
      'input[value="true"]'
    )!;
    option.click();
    expect(setFieldValue).toHaveBeenCalledWith('is_option', 'true');

    view.update({ house, form: form('true') });
    expect(checked(container)).toBe('true');
    expect(container.querySelector('input[value="true"]')).toBe(option);
    container.remove();
  });

  it('appears once the house allows options', () => {
    const container = document.createElement('div');
    const view = mountBookingOrOption(container, {
      house: { allow_option: false },
      form: form('false')
    });
    expect(container.childNodes).toHaveLength(0);
    view.update({ house: { allow_option: true }, form: form('false') });
    expect(container.querySelectorAll('input[type="radio"]')).toHaveLength(2);
  });
});
