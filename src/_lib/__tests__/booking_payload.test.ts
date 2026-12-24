import { buildBookingPayload } from '../booking_payload';
import type { PossibleValues } from '../../components/CalendarPage/formParts/form_types';

function buildValues(overrides: Partial<PossibleValues> = {}): PossibleValues {
  return {
    arrivalDate: { date: '2025-07-01' },
    departureDate: { date: '2025-07-08' },
    is_option: 'false',
    costs: {},
    adults: 2,
    children: 0,
    babies: 0,
    persons: 2,
    discount: 0,
    country: 'nl',
    cancel_insurance: '0',
    discount_code: '',
    extra_fields: {},
    ...overrides
  } as PossibleValues;
}

const baseParams = {
  objectCode: 'HOUSE1',
  portalCode: 'TEST',
  locale: 'nl',
  sessionIdentifier: null
};

describe('buildBookingPayload', () => {
  it('maps the required form values onto the REST param names', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues()
    });

    expect(payload).toEqual({
      portal_code: 'TEST',
      object_code: 'HOUSE1',
      starts_at: '2025-07-01',
      ends_at: '2025-07-08',
      is_option: false,
      language: 'nl',
      country: 'NL',
      adults: 2,
      children: 0,
      babies: 0,
      discount: 0,
      cancel_insurance: 0,
      costs: {}
    });
  });

  it('sends the currency the booking was started in', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({ currency: 'USD' })
    });

    expect(payload.currency).toBe('USD');
  });

  it('omits the currency on a single-currency portal (empty string)', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({ currency: '' })
    });

    expect(payload).not.toHaveProperty('currency');
  });

  it('does not leak internal form state', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({ unknown_booking_field: 'leaked' })
    });

    expect(payload).not.toHaveProperty('arrivalDate');
    expect(payload).not.toHaveProperty('departureDate');
    expect(payload).not.toHaveProperty('persons');
    expect(payload).not.toHaveProperty('unknown_booking_field');
    expect(payload).not.toHaveProperty('house_code');
    expect(payload).not.toHaveProperty('arrival_date');
  });

  it('converts is_option to a boolean', () => {
    expect(
      buildBookingPayload({
        ...baseParams,
        values: buildValues({ is_option: 'true' })
      }).is_option
    ).toBe(true);
  });

  it('coerces numeric values and falls back to 0', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({
        adults: '3' as unknown as number,
        children: '' as unknown as number,
        babies: 1,
        discount: '10' as unknown as number,
        cancel_insurance: '2'
      })
    });

    expect(payload).toMatchObject({
      adults: 3,
      children: 0,
      babies: 1,
      discount: 10,
      cancel_insurance: 2
    });
  });

  it('copes with values that are missing', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({
        adults: undefined,
        costs: undefined,
        cancel_insurance: '1',
        extra_fields: undefined
      })
    });

    expect(payload).toMatchObject({ adults: 0, costs: {} });
    expect(payload).not.toHaveProperty('extra_fields');
  });

  it('sends costs as an object of positive quantities', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({ costs: { '12': '2', '34': '0', '56': '' } })
    });

    expect(payload.costs).toEqual({ '12': 2 });
  });

  it('sends extra_fields as an object, omitting blank entries', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({
        extra_fields: { booking_field_4: 'Paris', destination: '  ' }
      })
    });

    expect(payload.extra_fields).toEqual({ booking_field_4: 'Paris' });
  });

  describe('date of birth', () => {
    const build = (
      cancel_insurance: PossibleValues['cancel_insurance'],
      bookingFields?: Array<{ id: string }>
    ) =>
      buildBookingPayload({
        ...baseParams,
        bookingFields,
        values: buildValues({
          cancel_insurance,
          extra_fields: { date_of_birth: '1988-10-14' }
        })
      }).extra_fields;

    it.each(['1', '2'] as const)('is sent with insurance %s', (insurance) => {
      expect(build(insurance)).toEqual({ date_of_birth: '1988-10-14' });
    });

    it('is not sent once the insurance is dropped', () => {
      expect(build('0')).toBeUndefined();
      expect(build('0', [{ id: 'email' }])).toBeUndefined();
    });

    it('is sent without insurance when the portal asks for it', () => {
      expect(build('0', [{ id: 'extra_fields.date_of_birth' }])).toEqual({
        date_of_birth: '1988-10-14'
      });
    });
  });

  it('omits extra_fields entirely when there is nothing to send', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({ extra_fields: { destination: '' } })
    });

    expect(payload).not.toHaveProperty('extra_fields');
  });

  it('includes the configured booking fields when filled in', () => {
    const payload = buildBookingPayload({
      ...baseParams,
      values: buildValues({
        first_name: 'Jane',
        last_name: ' Doe ',
        email: 'jane@example.com',
        phone: '',
        comment: 'Late arrival',
        discount_code: 'SUMMER10'
      })
    });

    expect(payload).toMatchObject({
      first_name: 'Jane',
      last_name: 'Doe',
      email: 'jane@example.com',
      comment: 'Late arrival',
      discount_code: 'SUMMER10'
    });
    expect(payload).not.toHaveProperty('phone');
  });

  it('includes the session identifier only when one is known', () => {
    expect(
      buildBookingPayload({
        ...baseParams,
        sessionIdentifier: 'SESSION123',
        values: buildValues()
      }).session_identifier
    ).toBe('SESSION123');

    expect(
      buildBookingPayload({ ...baseParams, values: buildValues() })
    ).not.toHaveProperty('session_identifier');
  });
});

describe('articles in the booking payload', () => {
  it('sends them only when there are some', () => {
    const articles = [{ code: 'boat', quantity: 1 }];
    const build = (lines: typeof articles) =>
      buildBookingPayload({
        ...baseParams,
        values: buildValues(),
        articles: lines
      });
    expect(build(articles).articles).toEqual(articles);
    expect(build([])).not.toHaveProperty('articles');
  });
});

describe('the pitch in the booking payload', () => {
  it('is only sent for a picked instance', () => {
    const build = (instanceId: number | null) =>
      buildBookingPayload({
        ...baseParams,
        values: buildValues(),
        instanceId
      });
    expect(build(12).instance_id).toBe(12);
    expect(build(null)).not.toHaveProperty('instance_id');
  });
});
