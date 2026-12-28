import type { CreateBookingResponse } from '../../../_lib/create_booking';
import {
  createExtrasMemory,
  type ExtrasMemory
} from '../../ArticlesPage/extrasView';
import type { BookingFailure } from './submitBooking';

/** How sending the booking ended. */
export interface Outcome {
  result: CreateBookingResponse | BookingFailure;
  /** The guest is on the way to another page. */
  redirecting: boolean;
}

/**
 * What the booking form keeps besides the values. A view can be replaced, such
 * as for another language, also while it is sending the booking.
 */
export interface BookingSession {
  /** The articles the guest added. */
  readonly extras: ExtrasMemory;
  isSending: () => boolean;
  /** How the booking ended, once the stay is booked. */
  booked: () => Outcome | null;
  startSending: () => void;
  /** Ends the sending and tells whoever follows. */
  finish: (outcome: Outcome) => void;
  /** Calls the listener when sending ends, until the result is called. */
  follow: (listener: (outcome: Outcome) => void) => () => void;
}

export function createBookingSession(): BookingSession {
  const listeners = new Set<(outcome: Outcome) => void>();
  let sending = false;
  let booked: Outcome | null = null;

  return {
    extras: createExtrasMemory(),
    isSending: () => sending,
    booked: () => booked,
    startSending() {
      sending = true;
    },
    finish(outcome) {
      sending = false;
      if (!('refusal' in outcome.result)) booked = outcome;
      listeners.forEach((listener) => listener(outcome));
    },
    follow(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}
