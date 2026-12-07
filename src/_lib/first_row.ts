/**
 * How many children of a wrapping (flex-wrap) container sit on its first row.
 * Children on the same row share an offsetTop, so count from the start until
 * the top changes. Returns 0 for an empty container.
 */
export function firstRowLength(container: HTMLElement): number {
  const children = Array.from(container.children) as HTMLElement[];
  if (children.length === 0) return 0;

  const top = children[0].offsetTop;
  const index = children.findIndex((child) => child.offsetTop !== top);
  return index === -1 ? children.length : index;
}

/**
 * Calls `onChange` with the first-row length now and whenever the container
 * resizes. Falls back to window resizes where ResizeObserver is missing.
 * Returns a function that stops observing.
 */
export function observeFirstRow(
  container: HTMLElement,
  onChange: (length: number) => void
): () => void {
  const update = (): void => onChange(firstRowLength(container));
  update();

  if (typeof ResizeObserver === 'undefined') {
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }

  const observer = new ResizeObserver(update);
  observer.observe(container);
  return () => observer.disconnect();
}
