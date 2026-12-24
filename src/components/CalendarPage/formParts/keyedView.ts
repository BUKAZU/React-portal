/** A mounted plain-TS view that takes new props without being rebuilt. */
export interface PlainView<P> {
  update: (props: P) => void;
  destroy: () => void;
}

export type MountView<P> = (container: HTMLElement, props: P) => PlainView<P>;

export interface BuiltView<P> {
  nodes: Node[];
  /** Brings the built elements in line with the props, in place. */
  sync: (props: P) => void;
}

/**
 * Mounts a view whose elements are built once and then updated in place, so
 * focus and hover state survive. Only a change in `structureOf` (which rows
 * and options exist, their texts) builds the elements again.
 *
 * `build` gets a function for the latest props, for use in event listeners.
 */
export function mountKeyedView<P>(
  container: HTMLElement,
  initial: P,
  structureOf: (props: P) => unknown[],
  build: (latest: () => P) => BuiltView<P>
): PlainView<P> {
  let props = initial;
  let structure = JSON.stringify(structureOf(initial));
  let built = build(() => props);

  const show = (): void => {
    container.replaceChildren(...built.nodes);
    built.sync(props);
  };
  show();

  return {
    update(next) {
      props = next;
      const nextStructure = JSON.stringify(structureOf(next));
      if (nextStructure === structure) {
        built.sync(next);
        return;
      }
      structure = nextStructure;
      built = build(() => props);
      show();
    },
    destroy() {
      container.replaceChildren();
    }
  };
}
