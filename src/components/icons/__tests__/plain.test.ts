import {
  arrowIcon,
  calendarIcon,
  checkIcon,
  chevronLeftIcon,
  chevronRightIcon,
  closeIcon,
  editIcon,
  gridIcon,
  imageIcon,
  infoIcon,
  loadingIcon,
  slidersIcon,
  viewListIcon
} from '../plain';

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

  it('draws the close icon, 14px by default', () => {
    expect(closeIcon().getAttribute('width')).toBe('14');
    expect(closeIcon(18).getAttribute('height')).toBe('18');
  });

  it('draws the arrow icon, 16px by default', () => {
    expect(arrowIcon().getAttribute('width')).toBe('16');
    expect(arrowIcon(18).getAttribute('height')).toBe('18');
    expect(arrowIcon().querySelector('path')?.getAttribute('d')).toBe(
      'M4 10h12M11 5l5 5-5 5'
    );
  });

  it('draws three pulsing bars for loading', () => {
    const bars = loadingIcon().querySelectorAll('rect');
    expect(Array.from(bars, (bar) => bar.getAttribute('x'))).toEqual([
      '0',
      '8',
      '16'
    ]);
    expect(bars[1].querySelectorAll('animate')).toHaveLength(3);
    expect(bars[2].querySelector('animate')?.getAttribute('begin')).toBe(
      '0.3s'
    );
  });

  it('draws the month navigation chevrons', () => {
    expect(chevronLeftIcon().querySelector('path')?.getAttribute('d')).toBe(
      'M12 5l-5 5 5 5'
    );
    expect(chevronRightIcon(20).getAttribute('width')).toBe('20');
    expect(chevronRightIcon().querySelector('path')?.getAttribute('d')).toBe(
      'M8 5l5 5-5 5'
    );
  });

  it('draws the edit pencil, 14px by default', () => {
    expect(editIcon().getAttribute('width')).toBe('14');
    expect(editIcon(20).getAttribute('height')).toBe('20');
    expect(editIcon().querySelector('path')?.getAttribute('d')).toBe(
      'M4 16h3l9-9-3-3-9 9z'
    );
  });

  it('draws the check mark, 12px by default', () => {
    expect(checkIcon().getAttribute('width')).toBe('12');
    expect(checkIcon(28).getAttribute('height')).toBe('28');
    expect(checkIcon().querySelector('path')?.getAttribute('d')).toBe(
      'M4 10l4 4 8-8'
    );
  });

  it('draws the grid and list icons, 18px by default', () => {
    expect(gridIcon().getAttribute('width')).toBe('18');
    expect(gridIcon(24).getAttribute('height')).toBe('24');
    expect(
      Array.from(gridIcon().querySelectorAll('rect'), (square) => [
        square.getAttribute('x'),
        square.getAttribute('y')
      ])
    ).toEqual([
      ['3', '3'],
      ['11', '3'],
      ['3', '11'],
      ['11', '11']
    ]);
    expect(viewListIcon().getAttribute('width')).toBe('18');
    expect(viewListIcon(24).getAttribute('height')).toBe('24');
    expect(viewListIcon().querySelector('path')?.getAttribute('d')).toBe(
      'M3 5h14M3 10h14M3 15h14'
    );
  });

  it('draws the sliders icon, 20px by default', () => {
    expect(slidersIcon().getAttribute('width')).toBe('20');
    expect(slidersIcon(16).getAttribute('height')).toBe('16');
    expect(
      Array.from(slidersIcon().querySelectorAll('circle'), (knob) => [
        knob.getAttribute('cx'),
        knob.getAttribute('cy')
      ])
    ).toEqual([
      ['13', '6'],
      ['7', '14']
    ]);
  });
});
