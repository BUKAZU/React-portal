import {
  appendArticleParams,
  ArticleRefusedError,
  billableArticles,
  refusedCodes,
  stayDays
} from '../article_extras';
import { article } from '../../__mocks__/articleFixtures';

describe('article extras rules', () => {
  it('keeps only articles with a category', () => {
    const boat = article();
    expect(billableArticles([boat, article({ category: null })])).toEqual([
      boat
    ]);
    expect(billableArticles()).toEqual([]);
  });

  it('lists the days of a stay across a month', () => {
    expect(stayDays('2026-01-30', '2026-02-01')).toEqual([
      '2026-01-30',
      '2026-01-31',
      '2026-02-01'
    ]);
  });

  it('starts every line with its code', () => {
    const params = new URLSearchParams();
    appendArticleParams(params, [
      { code: 'a', quantity: 1 },
      { code: 'b', quantity: 2, starts_at: 's', duration_minutes: 60 }
    ]);
    expect([...params.keys()]).toEqual([
      'articles[][code]',
      'articles[][quantity]',
      'articles[][code]',
      'articles[][quantity]',
      'articles[][starts_at]',
      'articles[][duration_minutes]'
    ]);
  });

  it('reads the refused codes', () => {
    expect(refusedCodes({ refused_articles: [{ article: 'a' }, {}] })).toEqual([
      'a'
    ]);
    expect(refusedCodes(null)).toEqual([]);
    expect(refusedCodes({})).toEqual([]);
    expect(new ArticleRefusedError('no', ['a']).codes).toEqual(['a']);
  });
});
