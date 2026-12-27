/** Framework-free rules for booking articles together with an accommodation. */
import type { Article } from './articles';

/** One article line of the price and booking requests. */
export interface BookingArticleLine {
  code: string;
  quantity: number;
  /** Only for rentals and services. */
  starts_at?: string;
  duration_minutes?: number;
}

/** The API refuses to book an article without a category together with a stay. */
export function billableArticles(articles: Article[] = []): Article[] {
  return articles.filter((article) => article.category !== null);
}

/** Runs for the whole stay: no day, time or duration, only a quantity. */
export function isWholeStay(article: Article): boolean {
  return !!article.booked_per_stay;
}

/** Whether the guest picks a day, start time and duration for the article. */
export function needsTime(article: Article): boolean {
  return article.article_type !== 'sellable' && !isWholeStay(article);
}

/** Calendar nights from arrival to departure. */
export function stayNights(arrival: string, departure: string): number {
  return Math.round((Date.parse(departure) - Date.parse(arrival)) / 86_400_000);
}

/**
 * The price of one unit for one night. The quote gives `unit_price` for the
 * whole stay; older answers only the total, which is shared out.
 */
export function nightlyAmount(
  unitPrice: number | string | null | undefined,
  subTotal: number | string,
  quantity: number,
  nights: number
): number {
  const unit =
    unitPrice == null ? Number(subTotal) / quantity : Number(unitPrice);
  return unit / Math.max(1, nights);
}

/** Every `yyyy-MM-dd` from arrival to departure, both included. */
export function stayDays(arrival: string, departure: string): string[] {
  const days: string[] = [];
  const day = new Date(`${arrival}T12:00:00Z`);
  while (day.toISOString().slice(0, 10) <= departure) {
    days.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return days;
}

/**
 * Adds the lines to a query string. `code` goes first on every line: the API
 * starts a new array element when a key repeats.
 */
export function appendArticleParams(
  params: URLSearchParams,
  lines: BookingArticleLine[]
): void {
  lines.forEach((line) => {
    Object.entries(line).forEach(([key, value]) => {
      params.append(`articles[][${key}]`, String(value));
    });
  });
}

/** One article line the API refused. */
export interface RefusedLine {
  code: string;
  /** The line as it was sent; absent when the API does not tell which one. */
  line?: BookingArticleLine;
  /** Without `line`: every line of the article in that request. */
  sent?: BookingArticleLine[];
  reason?: string;
}

/**
 * The article lines a 422 response refused, empty for other errors. `sent` are
 * the lines of that request, which the positions in the answer refer to.
 */
export function refusedLines(
  body: unknown,
  sent: BookingArticleLine[] = []
): RefusedLine[] {
  const refused = (
    body as {
      refused_articles?: {
        article?: string;
        index?: number;
        reason?: string;
      }[];
    } | null
  )?.refused_articles;
  const lines: RefusedLine[] = [];
  (refused ?? []).forEach(({ article, index, reason }) => {
    if (!article) return;
    const line = index === undefined ? undefined : sent[index];
    lines.push({
      code: article,
      ...(line?.code === article
        ? { line }
        : { sent: sent.filter(({ code }) => code === article) }),
      reason
    });
  });
  return lines;
}

/** The API refused one of the articles, so there is no price for the whole. */
export class ArticleRefusedError extends Error {
  readonly lines: RefusedLine[];

  constructor(message: string, lines: RefusedLine[]) {
    super(message);
    this.name = 'ArticleRefusedError';
    this.lines = lines;
  }
}
