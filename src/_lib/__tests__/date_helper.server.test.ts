/** @jest-environment node */
import { FormatIntl } from '../date_helper';

describe('FormatIntl without a window', () => {
  it('uses en-GB', () => {
    expect(FormatIntl(new Date(2024, 0, 15), { month: 'long' })).toBe(
      'January'
    );
  });
});
