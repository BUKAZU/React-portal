/** One child of a keyed list, with a way to bring it in line with new data. */
export interface KeyedChild<D> {
  node: ChildNode;
  sync: (data: D) => void;
}

/**
 * Gives a function that makes the children of `parent` match a list of unique
 * keys and returns them in that order. A child whose key stays is kept, and as
 * long as the order stays the same it is not moved either: moving an element
 * takes the focus away from it.
 */
export function keyedChildren<K, D>(
  parent: Node,
  create: (key: K) => KeyedChild<D>
): (keys: K[]) => KeyedChild<D>[] {
  let current = new Map<K, KeyedChild<D>>();

  return (keys) => {
    const next = new Map(
      keys.map((key) => [key, current.get(key) ?? create(key)] as const)
    );
    current.forEach(({ node }, key) => {
      if (!next.has(key)) node.remove();
    });
    current = next;

    const children = Array.from(next.values());
    let position = parent.firstChild;
    children.forEach(({ node }) => {
      if (node === position) position = node.nextSibling;
      else parent.insertBefore(node, position);
    });
    return children;
  };
}
