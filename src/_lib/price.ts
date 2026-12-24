import { http } from './http_client';
import { HTTPError } from 'ky';
import {
  appendArticleParams,
  ArticleRefusedError,
  refusedCodes,
  type BookingArticleLine
} from './article_extras';
import {
  CostType,
  PricesType
} from '../components/CalendarPage/Summary/cost_types';
import type { AccommodationDetail } from './accommodation';

/**
 * The REST price endpoint returns optional-cost objects with all CostType
 * fields plus the extra fields consumed by the booking form.
 */
export type RestOptionalCostType = CostType & {
  max_available: number;
  method_name: string;
  description?: string;
};

/** Full response of GET /portal_api/v1/accommodations/price. */
export type PriceResponse = Omit<PricesType, 'optional_house_costs'> & {
  arrival_date: string;
  departure_date: string;
  arrival_time: string | null;
  departure_time: string | null;
  currency: string;
  nights: number;
  base_price: number;
  total_price: number;
  insurances: Record<string, number>;
  on_site_house_costs: CostType[];
  person_percentages: unknown;
  night_percentages: unknown;
  /** Overrides PricesType: REST returns richer items with max_available, method_name, description. */
  optional_house_costs: RestOptionalCostType[];
  /** Only present when requested with includeAccommodation. */
  accommodation?: AccommodationDetail;
};

export interface FetchPriceParams {
  /** The configured api_url; only its origin is used to reach the REST API. */
  apiUrl: string;
  locale: string;
  portalCode: string;
  objectCode: string;
  /** Inclusive arrival date, yyyy-MM-dd. */
  startsAt: string;
  /** Inclusive departure date, yyyy-MM-dd. */
  endsAt: string;
  persons?: number;
  currency?: string;
  cancelInsurance?: number;
  discount?: number;
  discountCode?: string;
  /** Selected optional costs, keyed by house cost id. */
  costs?: Record<string, string | number>;
  /** Also return the accommodation metadata (booking form only). */
  includeAccommodation?: boolean;
  /** Articles booked with the stay. */
  articles?: BookingArticleLine[];
}

const PRICE_PATH = '/portal_api/v1/accommodations/price';

/**
 * Thrown when the API answers 200 but has no price for the requested period.
 * The backend then returns a stub without `currency` and with `nights: 0`
 * (e.g. the night prices do not cover the whole stay).
 */
export class PriceUnavailableError extends Error {
  constructor(startsAt: string, endsAt: string) {
    super(`No prices available for ${startsAt} - ${endsAt}`);
    this.name = 'PriceUnavailableError';
  }
}

/** The backend answers 422 when the night prices do not cover the period. */
const NO_PRICES_STATUS = 422;

/**
 * Build the REST price URL by reusing the origin of the configured
 * api_url, so staging/local overrides keep working.
 */
export function buildPriceUrl({
  apiUrl,
  portalCode,
  objectCode,
  startsAt,
  endsAt,
  persons,
  currency,
  cancelInsurance,
  discount,
  discountCode,
  costs,
  includeAccommodation,
  articles
}: Omit<FetchPriceParams, 'locale'>): string {
  const url = new URL(PRICE_PATH, new URL(apiUrl).origin);
  const params = new URLSearchParams({
    portal_code: portalCode,
    object_code: objectCode,
    starts_at: startsAt,
    ends_at: endsAt
  });

  if (persons !== undefined) params.set('persons', String(persons));
  if (currency) params.set('currency', currency);
  if (cancelInsurance !== undefined)
    params.set('cancel_insurance', String(cancelInsurance));
  if (discount !== undefined) params.set('discount', String(discount));
  if (discountCode) params.set('discount_code', discountCode);
  if (costs) {
    for (const [id, amount] of Object.entries(costs)) {
      params.set(`costs[${id}]`, String(amount));
    }
  }
  if (includeAccommodation) params.set('include_accommodation', 'true');

  if (articles) appendArticleParams(params, articles);

  url.search = params.toString();
  return url.toString();
}

/**
 * Fetch the booking price for an accommodation from the REST API.
 * Replaces the legacy GraphQL `booking_price` field.
 */
export async function fetchPrice(
  params: FetchPriceParams
): Promise<PriceResponse> {
  const url = buildPriceUrl(params);

  let price: PriceResponse;
  try {
    price = await http
      .get(url, { headers: { locale: params.locale } })
      .json<PriceResponse>();
  } catch (error) {
    if (error instanceof HTTPError) {
      if (error.response.status === NO_PRICES_STATUS) {
        // A missing price period and a refused article share this status.
        let body: { error?: string } | null = null;
        try {
          body = await error.response.json();
        } catch {
          // No readable body: treat it as a missing price period.
        }
        const codes = refusedCodes(body);
        if (codes.length) {
          throw new ArticleRefusedError(body!.error ?? '', codes);
        }
        throw new PriceUnavailableError(params.startsAt, params.endsAt);
      }
      throw new Error(`Price request failed (${error.response.status})`, {
        cause: error
      });
    }
    throw error;
  }

  // Older backends answer 200 with an empty stub instead of 422. Guard against
  // it so callers never feed an undefined currency into Intl.NumberFormat
  // ("Currency code is required with currency style").
  if (!price.currency) {
    throw new PriceUnavailableError(params.startsAt, params.endsAt);
  }

  return price;
}
