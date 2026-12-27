const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Minimal SVG element builder, the SVG counterpart of `el()` in `dom.ts`.
 * Attributes are set verbatim, so use their SVG names (`stroke-width`).
 */
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number> = {},
  ...children: SVGElement[]
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attributes).forEach(([name, value]) => {
    // A style attribute is refused by pages that forbid inline styles.
    if (name === 'style') node.style.cssText = String(value);
    else node.setAttribute(name, String(value));
  });
  node.append(...children);
  return node;
}
