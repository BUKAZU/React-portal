import {
  createBooking,
  CreateBookingError,
  type CreateBookingResponse
} from '../../../_lib/create_booking';
import type { CreateBookingPayload } from '../../../_lib/booking_payload';
import { isToken, TrackEvent } from '../../../_lib/Tracking';
import type { BookingFormConfigurationType } from '../../../types';
import type { Refusal } from './articleExtrasView';
import type { BookingFormErrors } from './formState';

type BookingRequest = Parameters<typeof createBooking>[0];

/** Why there is no booking, and where the guest has to look. */
export interface BookingFailure {
  /** For the dialog; null when the extras section explains it. */
  error: Error | null;
  /** By field, as the API names them. */
  fieldErrors: BookingFormErrors | null;
  refusal: Refusal | null;
}

const origin = ({
  locale,
  payload
}: {
  locale: string;
  payload: Pick<CreateBookingPayload, 'object_code' | 'portal_code'>;
}) => ({
  house_code: payload.object_code,
  portal_code: payload.portal_code,
  locale
});

/** Tracks which fields kept the guest from booking, never their values. */
export function trackFormError(
  where: ReturnType<typeof origin>,
  fields: string[]
): void {
  TrackEvent({
    ...where,
    interaction_type: 'booking_form_error',
    interaction_info: { fields: fields.filter(isToken) }
  });
}

/** Anything that went wrong other than an answer of the API. */
export const unexpectedFailure = (error: unknown): BookingFailure => ({
  error:
    error instanceof Error
      ? error
      : new Error('The booking could not be created'),
  fieldErrors: null,
  refusal: null
});

function toFailure(error: unknown, request: BookingRequest): BookingFailure {
  if (!(error instanceof CreateBookingError)) return unexpectedFailure(error);
  // Refused articles are explained in their own section, not in a dialog.
  if (error.refusedArticles.length > 0) {
    return {
      error: null,
      fieldErrors: null,
      refusal: { by: 'booking', lines: error.refusedArticles }
    };
  }
  if (error.fieldErrors) {
    const fieldErrors: BookingFormErrors = {};
    Object.entries(error.fieldErrors).forEach(([field, messages]) => {
      fieldErrors[field] = messages.join(' ');
    });
    return { error, fieldErrors, refusal: null };
  }
  // A clash found while confirming does not name the line.
  const clash = error.status === 422 && !!request.payload.articles?.length;
  return { error, fieldErrors: null, refusal: clash ? { by: 'clash' } : null };
}

/** Sends the booking, and tracks and sorts out what went wrong. */
export async function submitBooking(
  request: BookingRequest
): Promise<CreateBookingResponse | BookingFailure> {
  try {
    return await createBooking(request);
  } catch (error) {
    const where = origin(request);
    TrackEvent({
      ...where,
      interaction_type: 'booking_failed',
      interaction_info: {
        error_key:
          error instanceof CreateBookingError
            ? `http_${error.status}`
            : 'network'
      }
    });
    const failure = toFailure(error, request);
    if (failure.fieldErrors) {
      trackFormError(where, Object.keys(failure.fieldErrors));
    }
    return failure;
  }
}

/**
 * Where the guest goes after booking, if anywhere. The payment page wins over
 * booking.redirect_url and a configured thank-you page.
 */
export function pageAfterBooking(
  booking: CreateBookingResponse,
  { redirect_urls }: Partial<BookingFormConfigurationType>,
  locale: string
): string | null {
  return (
    (booking.redirect_to_payment && booking.payment_url) ||
    booking.redirect_url ||
    (redirect_urls as Record<string, string | undefined> | undefined)?.[
      locale
    ] ||
    null
  );
}
