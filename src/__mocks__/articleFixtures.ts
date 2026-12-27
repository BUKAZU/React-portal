import type { Article, ArticleQuote, Order } from '../_lib/articles';

export const article = (values: Partial<Article> = {}): Article => ({
  code: 'boat',
  article_type: 'rentable',
  name: 'Boat',
  description: 'A boat',
  short_description: 'Small boat',
  terms: 'Be careful',
  category: { name: 'Water' },
  image_url: 'https://img.test/boat.jpg',
  currency: 'EUR',
  deposit_amount: '50',
  min_duration_minutes: 60,
  max_duration_minutes: 120,
  duration_step_minutes: 60,
  start_step_minutes: 60,
  max_advance_days: null,
  max_quantity_per_order: 2,
  requires_house_booking: false,
  standalone_bookable: true,
  time_zone: 'Europe/Amsterdam',
  ...values
});

export const quote = (values: Partial<ArticleQuote> = {}): ArticleQuote => ({
  available: true,
  availability_reason: null,
  remaining: 3,
  priced: true,
  currency: 'EUR',
  sub_total: '25',
  deposit_total: '0',
  total: '25',
  pay_on_site: false,
  due_online: '25',
  due_on_site: '0',
  ...values
});

export const order = (values: Partial<Order> = {}): Order => ({
  order_nr: 'A1',
  status: 'confirmed',
  currency: 'EUR',
  total: '25',
  deposit_total: '0',
  on_site_total: '0',
  total_paid: '25',
  balance_due: '0',
  lines: [
    {
      name: 'Boat',
      article: 'boat',
      quantity: 1,
      sub_total: '25',
      line_type: 'rental',
      on_site: false,
      starts_at: '2026-07-10T10:00:00+02:00',
      ends_at: '2026-07-10T12:00:00+02:00'
    }
  ],
  ...values
});

export const config = {
  apiUrl: 'https://api.test',
  portalCode: 'P',
  locale: 'en'
};

/** Lets pending promise chains settle. */
export async function flush(): Promise<void> {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
}

export function change(node: Element, value?: string): void {
  if (value !== undefined) (node as HTMLInputElement).value = value;
  node.dispatchEvent(new Event('change', { bubbles: true }));
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
