/**
 * REST client for the article and order endpoints of the portal API
 * (/portal_api/v1/articles and /portal_api/v1/orders).
 */
import { HTTPError } from 'ky';
import { http } from './http_client';

export interface ArticleImage {
  url: string;
  thumbnail_url: string | null;
  preview_url: string | null;
  alt: string | null;
}

export interface Article {
  code: string;
  article_type: 'rentable' | 'sellable' | 'service';
  name: string;
  description: string | null;
  short_description: string | null;
  terms: string | null;
  category: { name: string | null } | null;
  image_url: string | null;
  images?: ArticleImage[];
  currency: string;
  deposit_amount: number | string | null;
  min_duration_minutes: number | null;
  max_duration_minutes: number | null;
  duration_step_minutes: number;
  max_advance_days: number | null;
  max_quantity_per_order: number | null;
  requires_house_booking: boolean;
  standalone_bookable: boolean;
  /** Runs for the whole stay: the guest only picks a quantity. Absent on older backends. */
  booked_per_stay?: boolean;
  /** How a whole-stay article is priced; null for the others. */
  stay_price_basis?: 'per_stay' | 'per_night' | null;
  start_step_minutes: number;
  time_zone: string;
  /** Turnaround time around a rental; the API does not send these yet. */
  buffer_before_minutes?: number | null;
  buffer_after_minutes?: number | null;
}

export interface ArticleQuote {
  available: boolean;
  availability_reason: string | null;
  remaining: number | null;
  priced: boolean;
  currency: string;
  /** One unit; for a whole-stay article, one unit for the whole stay. */
  unit_price?: number | string | null;
  sub_total: number | string | null;
  /** The amounts below are null when the article is not priced. */
  deposit_total: number | string | null;
  /** Price plus deposit, wherever they are paid. */
  total: number | string | null;
  pay_on_site: boolean;
  /** What the guest pays now; nothing for a pay-on-site article. */
  due_online: number | string | null;
  due_on_site: number | string | null;
}

/** The stay a whole-stay article is quoted for. */
export interface StayDates {
  arrival_date: string;
  departure_date: string;
}

export interface TimeWindow {
  starts_at: string;
  ends_at: string;
}

export interface OrderLine {
  name: string;
  /** Article code. */
  article: string | null;
  quantity: number;
  sub_total: number | string;
  line_type: 'rental' | 'sale' | 'service' | 'deposit';
  /** Paid at the location, not with the order. */
  on_site: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export interface Order {
  order_nr: string;
  status: string;
  currency: string;
  /** What is paid online: prices and deposits, without the on-site lines. */
  total: number | string;
  /** Every deposit, paid online or on site. */
  deposit_total: number | string;
  on_site_total: number | string;
  total_paid: number | string;
  balance_due: number | string;
  /** Only present in the response of `createOrder`. */
  access_token?: string;
  lines: OrderLine[];
}

export interface OrderPayload {
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  country: string;
  notes: string;
  /** Omitted on a single-currency portal. */
  currency?: string;
  /** Language the order is stored with. */
  language: string;
  idempotency_key: string;
  lines: {
    code: string;
    quantity: number;
    starts_at?: string;
    ends_at?: string;
  }[];
}

export interface ApiConfig {
  apiUrl: string;
  locale: string;
  portalCode: string;
}

/** A refused request; `message` is the API's translated explanation when it sent one. */
export class ArticleApiError extends Error {
  readonly status: number;

  constructor(status: number, message?: string) {
    super(message || `Article request failed (${status})`);
    this.name = 'ArticleApiError';
    this.status = status;
  }
}

export function buildArticleUrl(
  { apiUrl, portalCode }: Omit<ApiConfig, 'locale'>,
  path: string,
  params: Record<string, string> = {}
): string {
  const url = new URL(`/portal_api/v1/${path}`, new URL(apiUrl).origin);
  url.search = new URLSearchParams({
    portal_code: portalCode,
    ...params
  }).toString();
  return url.toString();
}

function toApiError(error: unknown): unknown {
  if (!(error instanceof HTTPError)) return error;
  // ky has read the body already; without JSON the status alone has to do.
  const data = error.data as { error?: string } | undefined;
  return new ArticleApiError(error.response.status, data?.error);
}

async function request<T>(
  config: ApiConfig,
  url: string,
  json?: unknown
): Promise<T> {
  const headers = { locale: config.locale };
  try {
    const response =
      json === undefined
        ? http.get(url, { headers })
        : http.post(url, { headers, json });
    return await response.json<T>();
  } catch (error) {
    throw toApiError(error);
  }
}

export function fetchArticles(config: ApiConfig): Promise<Article[]> {
  return request(config, buildArticleUrl(config, 'articles'));
}

export function fetchQuote(
  config: ApiConfig,
  code: string,
  quantity: number,
  window?: TimeWindow,
  currency?: string,
  objectCode?: string,
  stay?: StayDates
): Promise<ArticleQuote> {
  return request(
    config,
    buildArticleUrl(config, `articles/${encodeURIComponent(code)}/quote`, {
      quantity: String(quantity),
      ...window,
      ...(currency && { currency }),
      ...(objectCode && { object_code: objectCode }),
      ...stay
    })
  );
}

export async function fetchFreeWindows(
  config: ApiConfig,
  code: string,
  date: string,
  quantity: number,
  objectCode?: string
): Promise<TimeWindow[]> {
  const response = await request<{ windows: TimeWindow[] }>(
    config,
    buildArticleUrl(
      config,
      `articles/${encodeURIComponent(code)}/availability`,
      {
        date,
        quantity: String(quantity),
        ...(objectCode && { object_code: objectCode })
      }
    )
  );
  return response.windows;
}

export function createOrder(
  config: ApiConfig,
  payload: OrderPayload
): Promise<Order> {
  return request(config, buildArticleUrl(config, 'orders'), payload);
}

export function fetchOrder(config: ApiConfig, token: string): Promise<Order> {
  return request(
    config,
    buildArticleUrl(config, `orders/${encodeURIComponent(token)}`)
  );
}

/** Starts a payment and resolves to the checkout page of the payment provider. */
export async function startPayment(
  config: ApiConfig,
  token: string,
  redirectUrl: string
): Promise<string> {
  const response = await request<{ checkout_url: string }>(
    config,
    buildArticleUrl(config, `orders/${encodeURIComponent(token)}/payments`),
    { redirect_url: redirectUrl }
  );
  return response.checkout_url;
}
