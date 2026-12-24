import { svg } from '../../_lib/svg';

/** Shared attributes of the outline icons (Calendar.svg.tsx, Image.svg.tsx). */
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

/** Plain-DOM version of `Calendar.svg.tsx`. */
export function calendarIcon(size = 16): SVGSVGElement {
  return svg(
    'svg',
    outline(size),
    svg('rect', { x: 3, y: 4, width: 14, height: 13, rx: 2 }),
    svg('path', { d: 'M3 8h14M7 2v4M13 2v4' })
  );
}

/** Plain-DOM version of `Image.svg.tsx`. */
export function imageIcon(size = 24): SVGSVGElement {
  return svg(
    'svg',
    outline(size),
    svg('rect', { x: 3, y: 4, width: 14, height: 12, rx: 2 }),
    svg('circle', { cx: 7.5, cy: 8.5, r: 1.5 }),
    svg('path', { d: 'M17 13l-4-4-7 7' })
  );
}

/** Plain-DOM version of `info.svg.tsx`. */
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
