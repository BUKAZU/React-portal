import { createBookingSession, type Outcome } from '../bookingSession';

const refused = { result: { refusal: null }, redirecting: false } as Outcome;
const booked = { result: {}, redirecting: true } as Outcome;

describe('createBookingSession', () => {
  it('is booked after sending that succeeded', () => {
    const session = createBookingSession();
    const listener = jest.fn();
    const unfollow = session.follow(listener);

    session.startSending();
    expect(session.isSending()).toBe(true);
    session.finish(refused);
    expect(session.isSending()).toBe(false);
    expect(session.booked()).toBeNull();
    expect(listener).toHaveBeenLastCalledWith(refused);

    unfollow();
    session.finish(booked);
    expect(session.booked()).toBe(booked);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
