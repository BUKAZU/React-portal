import { svg } from '../svg';

describe('svg', () => {
  it('builds namespaced SVG elements with attributes and children', () => {
    const node = svg(
      'svg',
      { viewBox: '0 0 10 10', width: 10 },
      svg('path', { d: 'M0 0h10' })
    );
    expect(node.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(node.getAttribute('viewBox')).toBe('0 0 10 10');
    expect(node.getAttribute('width')).toBe('10');
    expect(node.firstElementChild?.tagName).toBe('path');
    expect(node.firstElementChild?.getAttribute('d')).toBe('M0 0h10');
  });

  it('works without attributes', () => {
    expect(svg('g').attributes).toHaveLength(0);
  });

  it('sets styles without a style attribute, which a page may forbid', () => {
    const setAttribute = jest.spyOn(Element.prototype, 'setAttribute');
    expect(svg('svg', { style: 'height: 16px;' }).style.height).toBe('16px');
    expect(setAttribute).not.toHaveBeenCalled();
    setAttribute.mockRestore();
  });
});
