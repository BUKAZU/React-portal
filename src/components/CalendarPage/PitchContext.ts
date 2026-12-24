import { createContext } from 'react';

/** The pitch picked on the campground map that is being booked. */
export interface Pitch {
  /** Null when the pitch is a whole accommodation. */
  instanceId: number | null;
  name: string;
}

/** Null outside the map: the booking is for the accommodation itself. */
export const PitchContext = createContext<Pitch | null>(null);
