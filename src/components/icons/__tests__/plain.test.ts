import { calendarIcon, imageIcon, infoIcon } from '../plain';

describe('plain icons', () => {
  it('draws the calendar icon, 16px by default', () => {
    const icon = calendarIcon();
    expect(icon.getAttribute('width')).toBe('16');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.getAttribute('stroke-width')).toBe('1.75');
    expect(icon.querySelector('rect')?.getAttribute('height')).toBe('13');
    expect(calendarIcon(20).getAttribute('height')).toBe('20');
  });

  it('draws the image icon, 24px by default', () => {
    const icon = imageIcon();
    expect(icon.getAttribute('width')).toBe('24');
    expect(icon.querySelector('circle')?.getAttribute('r')).toBe('1.5');
    expect(imageIcon(12).getAttribute('width')).toBe('12');
  });

  it('draws the info icon at the given size', () => {
    expect(infoIcon().getAttribute('style')).toBe('height: 16px; width: 16px;');
    expect(infoIcon('2em').getAttribute('style')).toBe(
      'height: 2em; width: 2em;'
    );
    expect(infoIcon().children).toHaveLength(3);
  });
});
