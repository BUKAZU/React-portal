import { ArticleApiError } from '../../../_lib/articles';
import {
  dateLabel,
  durationLabel,
  errorBox,
  errorMessage,
  field,
  money,
  select
} from '../shared';

describe('articles shared helpers', () => {
  it('formats money, durations and dates', () => {
    expect(money('25', 'EUR')).toBe('€25.00');
    expect(durationLabel(60)).toBe('1 h');
    expect(durationLabel(90)).toBe('1 h 30 min');
    expect(durationLabel(30)).toBe('30 min');
    expect(dateLabel('2026-07-10')).toContain('10');
  });

  it('shows API messages and hides internal errors', () => {
    expect(errorMessage(new ArticleApiError(422, 'Taken'))).toBe('Taken');
    expect(errorBox(new Error('secret')).textContent).not.toContain('secret');
  });

  it('builds form controls', () => {
    const node = select('a', [['1', 'One']], '1');
    expect(node.value).toBe('1');
    expect(field('Label', node).textContent).toBe('LabelOne');
  });
});
