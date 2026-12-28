type Child = Node | string | false | null | undefined;

/**
 * Minimal element builder. Strings become text nodes, so API content is never
 * parsed as HTML.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | boolean | undefined> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.entries(attributes).forEach(([name, value]) => {
    if (value === undefined || value === false) return;
    // A style attribute is refused by pages that forbid inline styles.
    if (name === 'style') node.style.cssText = String(value);
    else node.setAttribute(name, value === true ? '' : value);
  });
  node.append(...children.filter((child): child is Node | string => !!child));
  return node;
}

/**
 * Shows a text, leaving one that is the same alone: writing it again replaces
 * the text node, and a browser may drop a click when that happens in between
 * pressing and releasing.
 */
export function setText(node: Node, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
