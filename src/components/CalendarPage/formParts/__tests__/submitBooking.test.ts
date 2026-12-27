import {
  createBooking,
  CreateBookingError,
  type CreateBookingResponse
} from '../../../../_lib/create_booking';
import type { CreateBookingPayload } from '../../../../_lib/booking_payload';
import { TrackEvent } from '../../../../_lib/Tracking';
import {
  pageAfterBooking,
  submitBooking,
  trackFormError,
  unexpectedFailure
} from '../submitBooking';

jest.mock('../../../../_lib/create_booking', () => ({
  ...jest.requireActual('../../../../_lib/create_booking'),
  createBooking: jest.fn()
}));
jest.mock('../../../../_lib/Tracking', () => ({
  ...jest.requireActual('../../../../_lib/Tracking'),
  TrackEvent: jest.fn()
}));

const mockCreate = createBooking as jest.Mock;
const where = { house_code: 'HOUSE1', portal_code: 'TEST', locale: 'en' };
const booking = {
  booking_nr: 'B1',
  payment_url: 'https://pay.test/1',
  redirect_url: null
} as CreateBookingResponse;

const send = (articles: object[] = []) =>
  submitBooking({
    apiUrl: 'https://api.test',
    locale: 'en',
    payload: {
      object_code: 'HOUSE1',
      portal_code: 'TEST',
      articles
    } as unknown as CreateBookingPayload
  });

beforeEach(() => jest.clearAllMocks());

describe('submitBooking', () => {
  it('gives the booking and tracks nothing', async () => {
    mockCreate.mockResolvedValue(booking);
    expect(await send()).toBe(booking);
    expect(TrackEvent).not.toHaveBeenCalled();
  });

  it('leaves refused articles to their own section', async () => {
    const lines = [{ article: 'boat', line: 0 }];
    mockCreate.mockRejectedValue(
      new CreateBookingError(422, ['Taken'], undefined, lines as never)
    );
    expect(await send([{}])).toEqual({
      error: null,
      fieldErrors: null,
      refusal: { by: 'booking', lines }
    });
  });

  it('gives the errors by field and tracks their names', async () => {
    const error = new CreateBookingError(422, ['Wrong'], {
      email: ['is missing', 'is invalid']
    });
    mockCreate.mockRejectedValue(error);
    expect(await send()).toEqual({
      error,
      fieldErrors: { email: 'is missing is invalid' },
      refusal: null
    });
    expect(TrackEvent).toHaveBeenCalledWith({
      ...where,
      interaction_type: 'booking_failed',
      interaction_info: { error_key: 'http_422' }
    });
    expect(TrackEvent).toHaveBeenCalledWith({
      ...where,
      interaction_type: 'booking_form_error',
      interaction_info: { fields: ['email'] }
    });
  });

  it('suspects the articles of a clash only when there are any', async () => {
    const error = new CreateBookingError(422, ['Taken']);
    mockCreate.mockRejectedValue(error);
    expect(await send([{}])).toMatchObject({ error, refusal: { by: 'clash' } });
    expect(await send()).toMatchObject({ error, refusal: null });
  });

  it('passes a network error on', async () => {
    const error = new Error('offline');
    mockCreate.mockRejectedValue(error);
    expect(await send()).toEqual(unexpectedFailure(error));
    expect(TrackEvent).toHaveBeenCalledWith({
      ...where,
      interaction_type: 'booking_failed',
      interaction_info: { error_key: 'network' }
    });
  });
});

describe('unexpectedFailure', () => {
  it('has a message for something that is not an error', () => {
    expect(unexpectedFailure('oops').error?.message).toBe(
      'The booking could not be created'
    );
  });
});

describe('trackFormError', () => {
  it('leaves out what is not a plain name', () => {
    trackFormError(where, ['email', 'jane@example.com']);
    expect(TrackEvent).toHaveBeenCalledWith({
      ...where,
      interaction_type: 'booking_form_error',
      interaction_info: { fields: ['email'] }
    });
  });
});

describe('pageAfterBooking', () => {
  const redirect_urls = { en: 'https://site.test/thanks' } as never;

  it('prefers payment, then the page of the booking, then the portal', () => {
    const paid = {
      ...booking,
      redirect_to_payment: true,
      redirect_url: 'https://site.test/booking'
    };
    expect(pageAfterBooking(paid, { redirect_urls }, 'en')).toBe(
      'https://pay.test/1'
    );
    expect(
      pageAfterBooking(
        { ...paid, redirect_to_payment: false },
        { redirect_urls },
        'en'
      )
    ).toBe('https://site.test/booking');
    expect(pageAfterBooking(booking, { redirect_urls }, 'en')).toBe(
      'https://site.test/thanks'
    );
  });

  it('gives none when nothing is set', () => {
    expect(pageAfterBooking(booking, {}, 'en')).toBeNull();
    expect(pageAfterBooking(booking, { redirect_urls }, 'nl')).toBeNull();
  });
});
