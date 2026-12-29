import { act, createElement, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import PlainViewHost from '../PlainViewHost';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('PlainViewHost', () => {
  it('mounts once and passes new props on', () => {
    const update = jest.fn();
    const destroy = jest.fn();
    const mount = jest.fn((container: HTMLElement, props: { n: number }) => {
      container.textContent = `mounted with ${props.n}`;
      return { update, destroy };
    });
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (n: number) =>
      act(() =>
        root.render(
          createElement(PlainViewHost<{ n: number }>, {
            mount,
            props: { n },
            className: 'host'
          })
        )
      );

    render(1);
    expect(container.textContent).toBe('mounted with 1');
    render(2);
    expect(mount).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenLastCalledWith({ n: 2 });

    expect(destroy).not.toHaveBeenCalled();

    act(() => root.unmount());
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('keeps the view while the site hides the portal to load something', async () => {
    const destroy = jest.fn();
    const mount = jest.fn(() => ({ update: jest.fn(), destroy }));
    let loaded: () => void = () => undefined;
    let loading: Promise<void> | null = null;
    const Widget = () => {
      if (loading) throw loading;
      return null;
    };
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = () =>
      root.render(
        createElement(
          Suspense,
          { fallback: 'Loading' },
          createElement(PlainViewHost<object>, {
            mount,
            props: {},
            className: 'host'
          }),
          createElement(Widget)
        )
      );

    act(render);
    loading = new Promise((resolve) => {
      loaded = resolve;
    });
    act(render);
    expect(container.textContent).toBe('Loading');
    await act(async () => {
      loading = null;
      loaded();
    });
    expect(container.textContent).toBe('');
    expect(mount).toHaveBeenCalledTimes(1);
    expect(destroy).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});
