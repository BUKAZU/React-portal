import { loadCountries } from '../../../../_lib/countries';
import {
  mountBookingFields,
  visibleBookingFields,
  type BookingFieldsProps
} from '../bookingFieldsView';
import type { FormState } from '../formState';
import type { SingleBookingFieldType } from '../form_types';

jest.mock('../../../../_lib/countries', () => ({
  loadCountries: jest.fn().mockResolvedValue([
    { name: 'Netherlands', alpha2: 'nl' },
    { name: 'Germany', alpha2: 'de' }
  ])
}));

const portalSite = {
  first_name_label: 'First name',
  city_label: 'City',
  country_label: 'Country',
  booking_fields: [
    { id: '7', label: 'Remarks', field_type: 'textarea' },
    { id: '8', label: 'Dogs', field_type: 'number' }
  ]
};

const text = (id: string): SingleBookingFieldType => ({
  id,
  label: id,
  type: 'text'
});

function form(
  values: Record<string, unknown> = {},
  setFieldValue = jest.fn()
): FormState {
  return {
    values: {
      cancel_insurance: '0',
      ...values
    } as unknown as FormState['values'],
    errors: {},
    touched: {},
    setFieldValue
  };
}

let container: HTMLElement;
const settle = () => new Promise((resolve) => setTimeout(resolve));
const names = () =>
  Array.from(
    container.querySelectorAll<HTMLInputElement>('input, select, textarea'),
    ({ name }) => name
  );

function mount(bookingFields: SingleBookingFieldType[], state = form()) {
  const props: BookingFieldsProps = { bookingFields, portalSite, form: state };
  return { props, view: mountBookingFields(container, props) };
}

beforeEach(() => {
  window.__localeId__ = 'en';
  container = document.body.appendChild(document.createElement('div'));
});

afterEach(() => container.remove());

describe('visibleBookingFields', () => {
  const fields = [text('city'), text('first_name')];

  it('keeps the fields as they are without insurance', () => {
    expect(visibleBookingFields(fields, '0')).toBe(fields);
  });

  it.each(['1', '2'] as const)(
    'requires the full address with insurance %s',
    (insurance) => {
      const visible = visibleBookingFields(fields, insurance);
      expect(visible.map(({ id, required }) => [id, !!required])).toEqual([
        ['city', true],
        ['first_name', false],
        ['address', true],
        ['house_number', true],
        ['zipcode', true]
      ]);
    }
  );
});

describe('mountBookingFields', () => {
  it('reports what is entered', () => {
    const setFieldValue = jest.fn();
    mount([text('first_name'), text('7')], form({}, setFieldValue));
    const [name, remarks] =
      container.querySelectorAll<HTMLInputElement>('input, textarea');
    expect(remarks.tagName).toBe('TEXTAREA');
    name.value = 'Anna';
    name.dispatchEvent(new Event('input'));
    remarks.value = 'Late arrival';
    remarks.dispatchEvent(new Event('input'));
    expect(setFieldValue.mock.calls).toEqual([
      ['first_name', 'Anna'],
      ['extra_fields.booking_field_7', 'Late arrival']
    ]);
  });

  it('does not submit the form on Enter', () => {
    mount([text('first_name'), text('8')]);
    container.querySelectorAll('input').forEach((input) => {
      const press = (key: string) =>
        input.dispatchEvent(
          new KeyboardEvent('keypress', { key, cancelable: true })
        );
      expect(press('Enter')).toBe(false);
      expect(press('a')).toBe(true);
    });
  });

  it('uses the type of the portal field and a text input by default', () => {
    mount([
      { id: 'first_name', label: '' } as SingleBookingFieldType,
      text('8')
    ]);
    const inputs = container.querySelectorAll('input');
    expect(Array.from(inputs, ({ type }) => type)).toEqual(['text', 'number']);
  });

  it('leaves out portal fields that do not exist and missing labels', () => {
    const { props, view } = mount([text('99'), text('nickname')]);
    expect(names()).toEqual(['nickname']);
    expect(container.querySelector('label')?.textContent?.trim()).toBe('');
    view.update({ ...props, bookingFields: [text('nickname')] });
    view.update({ ...props, portalSite: { ...portalSite } });
    expect(names()).toEqual(['nickname']);
  });

  it('leaves the label of a portal field without one empty', () => {
    mountBookingFields(container, {
      bookingFields: [text('7')],
      portalSite: {
        booking_fields: [{ id: '7', label: null, field_type: 'text' }]
      },
      form: form()
    });
    expect(container.querySelector('label')?.textContent?.trim()).toBe('');
  });

  it('keeps the other rows and the focus when an insurance is taken', () => {
    const fields = [text('city'), text('first_name')];
    const { props, view } = mount(fields);
    const [city, name] = container.querySelectorAll('input');
    name.focus();

    view.update({ ...props, form: form({ cancel_insurance: '1' }) });
    expect(names()).toEqual([
      'city',
      'first_name',
      'address',
      'house_number',
      'zipcode'
    ]);
    expect(container.querySelector('input')).not.toBe(city);
    expect(container.querySelector('input')?.required).toBe(true);
    expect(container.querySelectorAll('input')[1]).toBe(name);
    expect(document.activeElement).toBe(name);

    view.update({ ...props, form: form({ cancel_insurance: '0' }) });
    expect(names()).toEqual(['city', 'first_name']);
    expect(document.activeElement).toBe(name);
  });

  it('builds the rows again for another portal', () => {
    const { props, view } = mount([text('first_name'), text('99')]);
    view.update({
      ...props,
      portalSite: { ...portalSite, first_name_label: 'Voornaam' }
    });
    expect(
      Array.from(container.querySelectorAll('label'), (label) =>
        label.textContent?.trim()
      )
    ).toEqual(['Voornaam']);
  });

  it('chooses the country of the form once the list is loaded', async () => {
    delete window.__localeId__;
    mount([text('country')], form({ country: 'de' }));
    const select = container.querySelector('select')!;
    expect(select.disabled).toBe(true);
    expect(select.value).toBe('');
    await settle();
    expect(loadCountries).toHaveBeenLastCalledWith('en');
    expect(select.disabled).toBe(false);
    expect(select.value).toBe('de');
  });

  it('stays empty when the list arrives after it was destroyed', async () => {
    const { view } = mount([text('country')]);
    view.destroy();
    await settle();
    expect(container.childNodes).toHaveLength(0);
  });
});
