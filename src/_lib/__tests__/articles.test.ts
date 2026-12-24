import { HTTPError } from 'ky';
import {
  ArticleApiError,
  buildArticleUrl,
  createOrder,
  fetchArticles,
  fetchFreeWindows,
  fetchOrder,
  fetchQuote,
  startPayment,
  type OrderPayload
} from '../articles';
import { http } from '../http_client';

jest.mock('../http_client', () => ({
  http: { get: jest.fn(), post: jest.fn() }
}));

const get = http.get as jest.Mock;
const post = http.post as jest.Mock;
const config = {
  apiUrl: 'https://api.test/graphql',
  portalCode: 'P',
  locale: 'nl'
};
const answers = (value: unknown) => ({ json: () => Promise.resolve(value) });
const fails = (error: unknown) => ({ json: () => Promise.reject(error) });
const httpError = (body: () => Promise<unknown>) => {
  const error = Object.create(HTTPError.prototype);
  Object.defineProperty(error, 'response', {
    value: { status: 422, json: body }
  });
  return error;
};

describe('articles REST client', () => {
  beforeEach(() => jest.resetAllMocks());

  it('builds URLs on the API origin', () => {
    expect(buildArticleUrl(config, 'articles')).toBe(
      'https://api.test/portal_api/v1/articles?portal_code=P'
    );
  });

  it('reads articles, quotes, windows and orders', async () => {
    get.mockReturnValue(answers({ windows: [] }));
    await fetchArticles(config);
    await fetchQuote(config, 'a b', 2, { starts_at: 's', ends_at: 'e' });
    expect(await fetchFreeWindows(config, 'a', '2026-01-01', 1)).toEqual([]);
    await fetchOrder(config, 'tok');

    expect(get.mock.calls[1][0]).toContain(
      'articles/a%20b/quote?portal_code=P&quantity=2&starts_at=s&ends_at=e'
    );
    expect(get.mock.calls[2][0]).toContain('availability?portal_code=P&date=');
    expect(get.mock.calls[3][0]).toContain('orders/tok?');
    expect(get.mock.calls[0][1]).toEqual({ headers: { locale: 'nl' } });
  });

  it('quotes a whole-stay article for the stay', async () => {
    get.mockReturnValue(answers({}));
    await fetchQuote(config, 'cot', 1, undefined, undefined, 'NL1', {
      arrival_date: '2026-07-10',
      departure_date: '2026-07-17'
    });
    expect(get.mock.calls[0][0]).toContain(
      'quantity=1&object_code=NL1&arrival_date=2026-07-10&departure_date=2026-07-17'
    );
  });

  it('adds the currency to a quote when given', async () => {
    get.mockReturnValue(answers({}));
    await fetchQuote(config, 'a', 1, undefined, 'GBP');
    expect(get.mock.calls[0][0]).toContain('currency=GBP');
  });

  it('creates orders and starts payments with POST', async () => {
    post.mockReturnValue(answers({ checkout_url: 'https://pay.test' }));
    const payload = { email: 'a@b.test' } as OrderPayload;
    await createOrder(config, payload);
    expect(await startPayment(config, 'tok', 'https://site.test')).toBe(
      'https://pay.test'
    );
    expect(post.mock.calls[0][1].json).toBe(payload);
    expect(post.mock.calls[1][1].json).toEqual({
      redirect_url: 'https://site.test'
    });
  });

  it("surfaces the API's message", async () => {
    get.mockReturnValue(
      fails(httpError(() => Promise.resolve({ error: 'Taken' })))
    );
    await expect(fetchArticles(config)).rejects.toEqual(
      new ArticleApiError(422, 'Taken')
    );
  });

  it('falls back to the status for a non-JSON body', async () => {
    get.mockReturnValue(fails(httpError(() => Promise.reject(new Error()))));
    await expect(fetchArticles(config)).rejects.toThrow(
      'Article request failed (422)'
    );
  });

  it('passes other errors through', async () => {
    get.mockReturnValue(fails(new Error('offline')));
    await expect(fetchArticles(config)).rejects.toThrow('offline');
  });

  it('names the accommodation on quotes and availability', async () => {
    get.mockReturnValue(answers({ windows: [] }));
    await fetchQuote(config, 'a', 1, undefined, undefined, 'NL1');
    await fetchFreeWindows(config, 'a', '2026-01-01', 1, 'NL1');
    expect(get.mock.calls[0][0]).toContain('object_code=NL1');
    expect(get.mock.calls[1][0]).toContain('object_code=NL1');
  });
});
