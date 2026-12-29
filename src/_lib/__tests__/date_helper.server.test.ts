/** @jest-environment node */
import { FormatIntl } from '../date_helper';

describe('FormatIntl without a window', () => {
  it('uses en-GB', () => {
    expect(FormatIntl(new Date(2024, 0, 15), { dateStyle: 'short' })).toBe(
      '15/01/2024'
    );
  });
});
