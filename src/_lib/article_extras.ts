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

/** The article codes a 422 response refused, empty for other errors. */
export function refusedCodes(body: unknown): string[] {
  const refused = (body as { refused_articles?: { article?: string }[] } | null)
    ?.refused_articles;
  return (refused ?? [])
    .map((line) => line.article)
    .filter((code): code is string => !!code);
}

/** The API refused one of the articles, so there is no price for the whole. */
export class ArticleRefusedError extends Error {
  readonly codes: string[];

  constructor(message: string, codes: string[]) {
    super(message);
    this.name = 'ArticleRefusedError';
    this.codes = codes;
  }
}
