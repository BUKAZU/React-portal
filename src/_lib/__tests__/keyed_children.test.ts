import { el } from '../dom';
import { keyedChildren } from '../keyed_children';

function setup() {
  const parent = el('div');
  document.body.replaceChildren(parent);
  const create = jest.fn((key: string) => {
    const node = el('button', {}, key);
    return {
      node,
      sync: (text: string) => {
        node.textContent = text;
      }
    };
  });
  return { parent, create, show: keyedChildren(parent, create) };
}

describe('keyedChildren', () => {
  it('returns the children in the order of the keys', () => {
    const { parent, show } = setup();

    show(['a', 'b']).forEach(({ sync }, index) => sync(`${index}`));

    expect(parent.textContent).toBe('01');
  });

  it('adds and removes children around the ones that stay', () => {
    const { parent, create, show } = setup();
    show(['a', 'b', 'c']);
    const kept = parent.children[1] as HTMLElement;
    kept.focus();

    show(['x', 'b', 'y', 'z']);

    expect(parent.textContent).toBe('xbyz');
    expect(parent.children[1]).toBe(kept);
    expect(document.activeElement).toBe(kept);
    expect(create).toHaveBeenCalledTimes(6);
  });

  it('follows a changed order', () => {
    const { parent, create, show } = setup();
    show(['a', 'b', 'c']);

    show(['c', 'a', 'b']);

    expect(parent.textContent).toBe('cab');
    expect(create).toHaveBeenCalledTimes(3);
  });

  it('can become empty', () => {
    const { parent, show } = setup();
    show(['a']);

    expect(show([])).toEqual([]);
    expect(parent.childNodes).toHaveLength(0);
  });
});
