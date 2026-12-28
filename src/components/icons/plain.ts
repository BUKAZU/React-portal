import { svg } from '../../_lib/svg';

/** Shared attributes of the outline icons (calendar, image). */
function outline(size: number): Record<string, string | number> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 20 20',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.75',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false'
  };
}

/** A calendar. */
export function calendarIcon(size = 16): SVGSVGElement {
  return svg(
    'svg',
    outline(size),
    svg('rect', { x: 3, y: 4, width: 14, height: 13, rx: 2 }),
    svg('path', { d: 'M3 8h14M7 2v4M13 2v4' })
  );
}

/** A picture. */
export function imageIcon(size = 24): SVGSVGElement {
  return svg(
    'svg',
    outline(size),
    svg('rect', { x: 3, y: 4, width: 14, height: 12, rx: 2 }),
    svg('circle', { cx: 7.5, cy: 8.5, r: 1.5 }),
    svg('path', { d: 'M17 13l-4-4-7 7' })
  );
}

/** An "i" in a circle. */
export function infoIcon(size = '16px'): SVGSVGElement {
  return svg(
    'svg',
    { viewBox: '0 0 100 100', style: `height: ${size}; width: ${size};` },
    svg('path', {
      d: 'M50,5c24.813,0,45,20.187,45,45c0,24.813-20.187,45-45,45C25.187,95,5,74.813,5,50C5,25.187,25.187,5,50,5   M50,0C22.386,0,0,22.386,0,50c0,27.614,22.386,50,50,50c27.614,0,50-22.386,50-50C100,22.386,77.614,0,50,0L50,0z'
    }),
    svg('circle', { cx: 50, cy: 29.546, r: 4.934 }),
    svg('rect', { x: 46.5, y: 41.21, width: 7, height: 34.179 })
  );
}

/** A thin arrow pointing right. */
export function arrowIcon(size = 16): SVGSVGElement {
  return svg('svg', outline(size), svg('path', { d: 'M4 10h12M11 5l5 5-5 5' }));
}

/** One bar of the loading icon, pulsing with the given delay. */
function loadingBar(x: number, begin: string): SVGRectElement {
  const animate = (attributeName: string, values: string): SVGElement =>
    svg('animate', {
      attributeName,
      attributeType: 'XML',
      values,
      begin,
      dur: '0.6s',
      repeatCount: 'indefinite'
    });
  return svg(
    'rect',
    { x, y: 10, width: 4, height: 10, fill: '#333', opacity: 0.2 },
    animate('opacity', '0.2; 1; .2'),
    animate('height', '10; 20; 10'),
    animate('y', '10; 5; 10')
  );
}

/** Plain-DOM version of `loading.svg.tsx`: three pulsing bars. */
export function loadingIcon(): SVGSVGElement {
  return svg(
    'svg',
    { width: '24px', height: '30px', viewBox: '0 0 24 30' },
    loadingBar(0, '0s'),
    loadingBar(8, '0.15s'),
    loadingBar(16, '0.3s')
  );
}

/** A chevron pointing left. */
export function chevronLeftIcon(size = 16): SVGSVGElement {
  return svg('svg', outline(size), svg('path', { d: 'M12 5l-5 5 5 5' }));
}

/** A chevron pointing right. */
export function chevronRightIcon(size = 16): SVGSVGElement {
  return svg('svg', outline(size), svg('path', { d: 'M8 5l5 5-5 5' }));
}

/** A pencil, 14px by default. */
export function editIcon(size = 14): SVGSVGElement {
  return svg('svg', outline(size), svg('path', { d: 'M4 16h3l9-9-3-3-9 9z' }));
}

/** A cross, 14px by default. */
export function closeIcon(size = 14): SVGSVGElement {
  return svg('svg', outline(size), svg('path', { d: 'M5 5l10 10M15 5L5 15' }));
}

/** A check mark, 12px by default. */
export function checkIcon(size = 12): SVGSVGElement {
  return svg('svg', outline(size), svg('path', { d: 'M4 10l4 4 8-8' }));
}

/** Four squares, 18px by default. */
export function gridIcon(size = 18): SVGSVGElement {
  const square = (x: number, y: number): SVGRectElement =>
    svg('rect', { x, y, width: 6, height: 6, rx: 1 });
  return svg(
    'svg',
    outline(size),
    square(3, 3),
    square(11, 3),
    square(3, 11),
    square(11, 11)
  );
}

/** Three lines below each other, 18px by default. */
export function viewListIcon(size = 18): SVGSVGElement {
  return svg(
    'svg',
    outline(size),
    svg('path', { d: 'M3 5h14M3 10h14M3 15h14' })
  );
}

/** Two sliders, 20px by default. */
export function slidersIcon(size = 20): SVGSVGElement {
  return svg(
    'svg',
    outline(size),
    svg('path', { d: 'M3 6h9M15 6h2M3 14h3M9 14h8' }),
    svg('circle', { cx: 13, cy: 6, r: 2 }),
    svg('circle', { cx: 7, cy: 14, r: 2 })
  );
}
