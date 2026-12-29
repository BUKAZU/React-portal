import { mountBookingFields } from '../bookingFieldsView';
import {
  createViewHost,
  renderWithForm,
  settled,
  type ViewHost
} from '../../../../__mocks__/viewHost';
import type { FormState } from '../formState';
import { loadCountries } from '../../../../_lib/countries';

jest.mock('../../../../_lib/countries', () => ({
  loadCountries: jest.fn().mockResolvedValue([
    { name: 'Netherlands', alpha2: 'nl' },
    { name: 'Germany', alpha2: 'de' }
  ])
}));

const mockLoadCountries = loadCountries as jest.Mock;

const mockPortalSite = {
  first_name_label: 'First name',
  last_name_label: 'Last name',
  email_label: 'Email',
  country_label: 'Country',
  booking_fields: [{ id: '42', label: 'Custom field', field_type: 'text' }]
};

const defaultValues = {
  arrivalDate: {} as any,
  departureDate: {} as any,
  is_option: 'false' as const,
  costs: {},
  adults: 2,
  children: 0,
  babies: 0,
  persons: 2,
  discount: 0,
  country: '',
  cancel_insurance: '0' as const,
  discount_code: '',
  extra_fields: {},
  first_name: '',
  last_name: '',
  email: ''
};

let container: HTMLDivElement;
let host: ViewHost<Parameters<typeof mountBookingFields>[1]>;

beforeEach(() => {
  (window as any).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
  host = createViewHost(container, mountBookingFields);
});

afterEach(() => {
  delete (window as any).__localeId__;
  host.unmount();
  container.remove();
});

function renderFields(
  bookingFields: any[],
  values: Record<string, any> = defaultValues,
  errors: Record<string, string> = {},
  touched: Record<string, any> = {},
  portalSite = mockPortalSite
) {
  renderWithForm(
    host,
    { values: values as unknown as FormState['values'], errors, touched },
    (form) => ({ bookingFields, portalSite, form })
  );
}

describe('OptionalBookingFields - section heading', () => {
  it('renders the personal details heading', () => {
    renderFields([]);
    const heading = container.querySelector('h2');
    expect(heading?.textContent).toBe('Your information');
  });
});

describe('OptionalBookingFields - default (text/email/textarea) fields', () => {
  it('renders a text input for a text field', () => {
    renderFields([{ id: 'first_name', type: 'text', required: false }]);
    const input = container.querySelector('input');
    expect(input).not.toBeNull();
  });

  it('sets required on a required native input field', () => {
    renderFields([{ id: 'first_name', type: 'text', required: true }]);
    const input = container.querySelector('input');
    expect(input?.hasAttribute('required')).toBe(true);
  });

  it('does not set required on an optional native input field', () => {
    renderFields([{ id: 'first_name', type: 'text', required: false }]);
    const input = container.querySelector('input');
    expect(input?.hasAttribute('required')).toBe(false);
  });

  it('renders a label using the PortalSite label property', () => {
    renderFields([{ id: 'first_name', type: 'text', required: false }]);
    const label = container.querySelector('label');
    expect(label?.textContent?.trim()).toBe('First name');
  });

  it('renders a required indicator (*) for required fields', () => {
    renderFields([{ id: 'first_name', type: 'text', required: true }]);
    const spans = Array.from(container.querySelectorAll('span'));
    const requiredIndicator = spans.find((span) => span.textContent === '*');
    expect(requiredIndicator).not.toBeUndefined();
  });

  it('does not render a required indicator for optional fields', () => {
    renderFields([{ id: 'first_name', type: 'text', required: false }]);
    const spans = Array.from(container.querySelectorAll('span'));
    const requiredIndicator = spans.find((span) => span.textContent === '*');
    expect(requiredIndicator).toBeUndefined();
  });

  it('renders an error message when there is an error and the field is touched', () => {
    renderFields(
      [{ id: 'first_name', type: 'text', required: true }],
      defaultValues,
      { first_name: 'This field is required.' },
      { first_name: true }
    );
    const errorDiv = container.querySelector('.error-message');
    expect(errorDiv).not.toBeNull();
    expect(errorDiv?.textContent).toBe('This field is required.');
  });

  it('does not render an error message when the field is not touched', () => {
    renderFields(
      [{ id: 'first_name', type: 'text', required: true }],
      defaultValues,
      { first_name: 'This field is required.' },
      {}
    );
    const errorDiv = container.querySelector('.error-message');
    expect(errorDiv).toBeNull();
  });

  it('renders an email input for an email field', () => {
    renderFields([{ id: 'email', type: 'email', required: true }]);
    const input = container.querySelector('input');
    expect(input).not.toBeNull();
  });
});

describe('OptionalBookingFields - country field', () => {
  it('renders a select element for the country field', () => {
    renderFields([{ id: 'country', type: 'select', required: true }]);
    const select = container.querySelector('select');
    expect(select).not.toBeNull();
  });

  it('renders country options from the locale list', async () => {
    renderFields([{ id: 'country', type: 'select', required: true }]);
    await settled();
    const options = container.querySelectorAll('option');
    expect(options.length).toBeGreaterThan(0);
  });

  it('renders a required indicator for a required country field', () => {
    renderFields([{ id: 'country', type: 'select', required: true }]);
    const spans = Array.from(container.querySelectorAll('span'));
    const requiredIndicator = spans.find((span) => span.textContent === '*');
    expect(requiredIndicator).not.toBeUndefined();
  });

  it('sets required on a required country select', () => {
    renderFields([{ id: 'country', type: 'select', required: true }]);
    const select = container.querySelector('select');
    expect(select?.hasAttribute('required')).toBe(true);
  });

  it('renders an error message for the country field when there is an error', () => {
    renderFields(
      [{ id: 'country', type: 'select', required: true }],
      defaultValues,
      { country: 'This field is required.' }
    );
    const errorDiv = container.querySelector('.error-message');
    expect(errorDiv).not.toBeNull();
    expect(errorDiv?.textContent).toBe('This field is required.');
  });

  it('disables the select while countries are loading', () => {
    mockLoadCountries.mockReturnValueOnce(new Promise(() => {}));
    renderFields([{ id: 'country', type: 'select', required: true }]);
    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    expect(select?.disabled).toBe(true);
  });

  it('enables the select once countries have loaded', async () => {
    renderFields([{ id: 'country', type: 'select', required: true }]);
    await settled();
    const select = container.querySelector('select');
    expect(select?.disabled).toBe(false);
  });

  it('enables the select and leaves list empty when loadCountries rejects', async () => {
    mockLoadCountries.mockRejectedValueOnce(new Error('chunk load error'));
    renderFields([{ id: 'country', type: 'select', required: true }]);
    await settled();
    const select = container.querySelector('select');
    expect(select?.disabled).toBe(false);
    expect(container.querySelectorAll('option').length).toBe(1);
  });

  it('shows nothing when the countries arrive after unmounting', async () => {
    let resolveCountries!: (value: { name: string; alpha2: string }[]) => void;
    mockLoadCountries.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCountries = resolve;
      })
    );
    renderFields([{ id: 'country', type: 'select', required: true }]);
    host.unmount();
    resolveCountries([{ name: 'Test Country', alpha2: 'xx' }]);
    await settled();
    expect(container.childNodes).toHaveLength(0);
  });
});

describe('OptionalBookingFields - date field', () => {
  it('renders a date input under the name of the field', () => {
    renderFields([{ id: 'date_of_birth', type: 'date', required: true }]);
    const input = container.querySelector<HTMLInputElement>(
      '#bukazu_form_date_of_birth input'
    );
    expect(input?.type).toBe('date');
    expect(input?.name).toBe('date_of_birth');
    expect(input?.required).toBe(true);
  });
});

describe('OptionalBookingFields - booking_field type (integer id)', () => {
  it('renders a label with the booking field label from PortalSite', () => {
    renderFields([{ id: '42', type: 'booking_field', required: false }]);
    const label = container.querySelector('label');
    expect(label?.textContent?.trim()).toBe('Custom field');
  });

  it('renders a required indicator for required booking fields', () => {
    renderFields([{ id: '42', type: 'booking_field', required: true }]);
    const spans = Array.from(container.querySelectorAll('span'));
    const requiredIndicator = spans.find((span) => span.textContent === '*');
    expect(requiredIndicator).not.toBeUndefined();
  });

  it('sets required on required booking fields', () => {
    renderFields([{ id: '42', type: 'booking_field', required: true }]);
    const input = container.querySelector(
      'input[name="extra_fields.booking_field_42"]'
    );
    expect(input?.hasAttribute('required')).toBe(true);
  });

  it('renders an error message when the booking_field has an error and is touched (via extra_fields)', () => {
    renderFields(
      [{ id: '42', type: 'booking_field', required: true }],
      defaultValues,
      { '42': 'This field is required.' },
      { extra_fields: { booking_field_42: true } }
    );
    const errorDiv = container.querySelector('.error-message');
    expect(errorDiv).not.toBeNull();
    expect(errorDiv?.textContent).toBe('This field is required.');
  });

  it('renders an error message when the booking_field has an error and the top-level field is touched', () => {
    renderFields(
      [{ id: '42', type: 'booking_field', required: true }],
      defaultValues,
      { '42': 'This field is required.' },
      { '42': true }
    );
    const errorDiv = container.querySelector('.error-message');
    expect(errorDiv).not.toBeNull();
  });

  it('does not render an error message when the booking_field is not touched', () => {
    renderFields(
      [{ id: '42', type: 'booking_field', required: true }],
      defaultValues,
      { '42': 'This field is required.' },
      {}
    );
    const errorDiv = container.querySelector('.error-message');
    expect(errorDiv).toBeNull();
  });

  it('detects booking_field via integer string id (isInt)', () => {
    const portalSiteWithExtraField = {
      ...mockPortalSite,
      booking_fields: [
        ...mockPortalSite.booking_fields,
        { id: '99', label: 'Extra field', field_type: 'text' }
      ]
    };
    renderFields(
      [{ id: '99', type: 'text', required: false }],
      defaultValues,
      {},
      {},
      portalSiteWithExtraField
    );
    const label = container.querySelector('label');
    expect(label?.textContent?.trim()).toBe('Extra field');
  });
});

describe('OptionalBookingFields - cancel_insurance required address fields', () => {
  it('adds required address fields when cancel_insurance is "1"', () => {
    renderFields([], { ...defaultValues, cancel_insurance: '1' });
    const formRows = container.querySelectorAll('.form-row');
    expect(formRows.length).toBeGreaterThan(0);
  });

  it('adds required address fields when cancel_insurance is "2"', () => {
    renderFields([], { ...defaultValues, cancel_insurance: '2' });
    const formRows = container.querySelectorAll('.form-row');
    expect(formRows.length).toBeGreaterThan(0);
  });

  it('does not add address fields when cancel_insurance is "0"', () => {
    renderFields([], { ...defaultValues, cancel_insurance: '0' });
    const formRows = container.querySelectorAll('.form-row');
    expect(formRows.length).toBe(0);
  });
});
