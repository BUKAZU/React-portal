import {
  appendArticleParams,
  ArticleRefusedError,
  billableArticles,
  isWholeStay,
  needsTime,
  nightlyAmount,
  refusedLines,
  stayDays,
  stayNights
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

  it('asks a time only of timed articles that are not booked per stay', () => {
    const cot = article({ booked_per_stay: true });
    expect(isWholeStay(cot)).toBe(true);
    expect(isWholeStay(article())).toBe(false);
    expect(needsTime(article())).toBe(true);
    expect(needsTime(article({ article_type: 'service' }))).toBe(true);
    expect(needsTime(cot)).toBe(false);
    expect(needsTime(article({ article_type: 'sellable' }))).toBe(false);
  });

  it('counts calendar nights, also across a clock change', () => {
    expect(stayNights('2026-07-10', '2026-07-17')).toBe(7);
    expect(stayNights('2026-10-20', '2026-10-27')).toBe(7);
    expect(stayNights('2026-01-30', '2026-02-01')).toBe(2);
  });

  it('works out the amount of one unit for one night', () => {
    expect(nightlyAmount('70', '140', 2, 7)).toBe(10);
    expect(nightlyAmount(70, 140, 2, 7)).toBe(10);
    expect(nightlyAmount(null, '140', 2, 7)).toBe(10);
    expect(nightlyAmount(undefined, 30, 1, 0)).toBe(30);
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

  it('reads the refused lines', () => {
    const sent = [
      { code: 'b', quantity: 1 },
      { code: 'a', quantity: 2 }
    ];
    expect(
      refusedLines(
        {
          refused_articles: [
            { article: 'a', index: 1, reason: 'full' },
            // Not a position of that article, and none at all.
            { article: 'a', index: 0 },
            { article: 'a', index: 9 },
            { article: 'a' },
            {}
          ]
        },
        sent
      )
    ).toEqual([
      { code: 'a', line: sent[1], reason: 'full' },
      { code: 'a', sent: [sent[1]] },
      { code: 'a', sent: [sent[1]] },
      { code: 'a', sent: [sent[1]] }
    ]);
    expect(refusedLines(null)).toEqual([]);
    expect(refusedLines({})).toEqual([]);
    expect(new ArticleRefusedError('no', [{ code: 'a' }]).lines).toEqual([
      { code: 'a' }
    ]);
  });
});
