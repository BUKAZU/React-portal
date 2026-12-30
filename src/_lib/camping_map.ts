/**
 * REST client for the campground map endpoints of the portal API
 * (/portal_api/v1/accommodations/map and .../map/availability).
 */
import { HTTPError } from 'ky';
import { http } from './http_client';
import type { ApiConfig } from './articles';

/** A pitch on the map: a whole accommodation, or one instance of it. */
export interface MapSpot {
  id: string;
  object_code: string;
  /** Null for a marker on a whole accommodation. */
  instance_id: number | null;
  /** Position as percentages of the image width and height. */
  x: number;
  y: number;
  name: string;
  house_type: string;
}

/** An accommodation with pitches on the map, once however many it has. */
export interface MapAccommodation {
  object_code: string;
  name: string;
  /** `value` is 'y' for something it has, otherwise an amount or an option. */
  properties: { id: number; name: string; value: string }[];
}

export interface CampingMap {
  location_id: number;
  name: string;
  image_url: string;
  /** The 3D model of the site (GLB); null or absent without one. */
  model_url?: string | null;
  spots: MapSpot[];
  /** Absent on older backends. */
  accommodations?: MapAccommodation[];
}

export interface SpotAvailability {
  id: string;
  available: boolean;
  /** Null when the pitch is not available. */
  price: { total_price: number; currency: string } | null;
}

export interface MapStay {
  /** yyyy-MM-dd. */
  arrival: string;
  departure: string;
  persons: number;
  currency?: string;
}

export class CampingMapError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Campground map request failed (${status})`);
    this.name = 'CampingMapError';
    this.status = status;
  }
}

export function buildMapUrl(
  { apiUrl, portalCode }: Omit<ApiConfig, 'locale'>,
  path: 'map' | 'map/availability',
  params: Record<string, string>
): string {
  const url = new URL(
    `/portal_api/v1/accommodations/${path}`,
    new URL(apiUrl).origin
  );
  url.search = new URLSearchParams({
    portal_code: portalCode,
    ...params
  }).toString();
  return url.toString();
}

async function request<T>(config: ApiConfig, url: string): Promise<T> {
  try {
    return await http
      .get(url, { headers: { locale: config.locale } })
      .json<T>();
  } catch (error) {
    if (error instanceof HTTPError) {
      throw new CampingMapError(error.response.status);
    }
    throw error;
  }
}

/** The map of the location that `objectCode` belongs to. */
export function fetchCampingMap(
  config: ApiConfig,
  objectCode: string
): Promise<CampingMap> {
  return request(
    config,
    buildMapUrl(config, 'map', { object_code: objectCode })
  );
}

/** Free or taken, with the price, for every pitch on the map. */
export async function fetchMapAvailability(
  config: ApiConfig,
  locationId: number,
  { arrival, departure, persons, currency }: MapStay
): Promise<SpotAvailability[]> {
  const response = await request<{ spots: SpotAvailability[] }>(
    config,
    buildMapUrl(config, 'map/availability', {
      location_id: String(locationId),
      starts_at: arrival,
      ends_at: departure,
      persons: String(persons),
      ...(currency && { currency })
    })
  );
  return response.spots;
}
