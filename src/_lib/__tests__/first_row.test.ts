import { firstRowLength, observeFirstRow } from '../first_row';

function containerWithTops(tops: number[]): HTMLDivElement {
  const container = document.createElement('div');
  tops.forEach((top) => {
    const child = document.createElement('div');
    Object.defineProperty(child, 'offsetTop', { value: top });
    container.appendChild(child);
  });
  return container;
}

describe('firstRowLength', () => {
  it('returns 0 for an empty container', () => {
    expect(firstRowLength(document.createElement('div'))).toBe(0);
  });

  it('counts the children sharing the first top', () => {
    expect(firstRowLength(containerWithTops([0, 0, 340, 340]))).toBe(2);
  });

  it('returns 1 when every child is on its own row', () => {
    expect(firstRowLength(containerWithTops([0, 340, 680]))).toBe(1);
  });

  it('returns all children when they fit on one row', () => {
    expect(firstRowLength(containerWithTops([0, 0, 0]))).toBe(3);
  });
});

describe('observeFirstRow', () => {
  const originalResizeObserver = globalThis.ResizeObserver;

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
  });

  it('reports now and on every resize, until stopped', () => {
    let trigger: () => void = () => undefined;
    const disconnect = jest.fn();
    const observe = jest.fn();
    globalThis.ResizeObserver = jest.fn((callback: () => void) => {
      trigger = callback;
      return { observe, disconnect, unobserve: jest.fn() };
    }) as unknown as typeof ResizeObserver;

    const container = containerWithTops([0, 0, 340]);
    const onChange = jest.fn();
    const stop = observeFirstRow(container, onChange);

    expect(onChange).toHaveBeenLastCalledWith(2);
    expect(observe).toHaveBeenCalledWith(container);

    trigger();
    expect(onChange).toHaveBeenCalledTimes(2);

    stop();
    expect(disconnect).toHaveBeenCalled();
  });

  it('falls back to window resizes without ResizeObserver', () => {
    // @ts-expect-error simulate a browser without ResizeObserver
    delete globalThis.ResizeObserver;

    const onChange = jest.fn();
    const stop = observeFirstRow(containerWithTops([0, 340]), onChange);
    expect(onChange).toHaveBeenLastCalledWith(1);

    window.dispatchEvent(new Event('resize'));
    expect(onChange).toHaveBeenCalledTimes(2);

    stop();
    window.dispatchEvent(new Event('resize'));
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
