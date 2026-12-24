import {
  bindControl,
  createCountSelect,
  createDateField,
  createErrorLine,
  createNumberField
} from '../fieldsView';
import type { FormState } from '../formState';

function form(
  values: Record<string, unknown>,
  patch: Partial<FormState> = {}
): FormState {
  return {
    values: values as unknown as FormState['values'],
    errors: {},
    touched: {},
    setFieldValue: jest.fn(),
    ...patch
  };
}

beforeEach(() => {
  window.__localeId__ = 'en';
});

describe('bindControl', () => {
  it('reports an edit once, although browsers send two events', () => {
    const input = document.createElement('input');
    const state = form({ city: 'Breda' });
    bindControl(input, 'city', () => state)(state);
    expect(input.value).toBe('Breda');

    input.value = 'Tilburg';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    expect(state.setFieldValue).toHaveBeenCalledTimes(1);
    expect(state.setFieldValue).toHaveBeenCalledWith('city', 'Tilburg');
  });

  it('keeps the cursor in place when the value did not change', () => {
    const input = document.createElement('input');
    const state = form({ city: 'Breda' });
    const sync = bindControl(input, 'city', () => state);
    sync(state);
    input.setSelectionRange(2, 2);
    sync(form({ city: 'Breda' }));
    expect(input.selectionStart).toBe(2);
  });

  it('shows the first option for a value that is not on offer', () => {
    const select = createCountSelect({}, 2);
    const state = form({ adults: 9 });
    bindControl(select, 'adults', () => state)(state);
    expect(select.value).toBe('0');
  });
});

describe('createErrorLine', () => {
  it('is only there while there is an error', () => {
    const parent = document.createElement('div');
    const show = createErrorLine(parent);
    show(undefined);
    expect(parent.children).toHaveLength(0);
    show('required');
    const line = parent.firstChild;
    show('required');
    expect(parent.children).toHaveLength(1);
    expect(parent.firstChild).toBe(line);
    show('too young');
    expect(parent.textContent).toBe('too young');
    show(false);
    expect(parent.children).toHaveLength(0);
  });
});

describe('createNumberField', () => {
  it('offers 0 to count, with the label and explanation', () => {
    const state = form({ adults: 2 });
    const field = createNumberField(
      { name: 'adults', count: 3, description: 'from 18' },
      () => state
    );
    field.sync(state);
    const select = field.node.querySelector('select')!;
    expect(Array.from(select.options, ({ value }) => value)).toEqual([
      '0',
      '1',
      '2',
      '3'
    ]);
    expect(select.value).toBe('2');
    expect(field.node.querySelector('label')?.htmlFor).toBe('adults');
    expect(field.node.querySelector('.age-description')?.textContent).toBe(
      'from 18'
    );
  });

  it('shows its error once it was touched', () => {
    const state = form({ adults: 0 }, { errors: { adults: 'one adult' } });
    const field = createNumberField(
      { name: 'adults', count: 3, description: '' },
      () => state
    );
    field.sync(state);
    expect(field.node.querySelector('.error-message')).toBeNull();
    field.sync({ ...state, touched: { adults: true } });
    expect(field.node.querySelector('.error-message')?.textContent).toBe(
      'one adult'
    );
  });
});

describe('createDateField', () => {
  const name = 'extra_fields.date_of_birth';

  it('shows and reports the date', () => {
    const state = form({ extra_fields: { date_of_birth: '1990-05-01' } });
    const field = createDateField(
      { name, required: true, description: 'for the insurer' },
      () => state
    );
    field.sync(state);
    const input = field.node.querySelector('input')!;
    expect(input.type).toBe('date');
    expect(input.required).toBe(true);
    expect(input.value).toBe('1990-05-01');
    expect(field.node.id).toBe(`bukazu_form_${name}`);
    expect(field.node.querySelector('.bu-input-description')?.textContent).toBe(
      'for the insurer'
    );

    input.value = '1991-06-02';
    input.dispatchEvent(new Event('change'));
    expect(state.setFieldValue).toHaveBeenCalledWith(name, '1991-06-02');
  });

  it('is optional by default and shows its error once it was touched', () => {
    const state = form({}, { errors: { [name]: 'too young' } });
    const field = createDateField({ name }, () => state);
    field.sync(state);
    expect(field.node.querySelector('input')?.required).toBe(false);
    expect(field.node.querySelector('.error-message')).toBeNull();
    field.sync({
      ...state,
      touched: { extra_fields: { date_of_birth: true } }
    });
    expect(field.node.querySelector('.error-message')?.textContent).toBe(
      'too young'
    );
  });
});
