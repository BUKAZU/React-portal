import React, { act, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { AppContext } from '../../../AppContext';
import type { LocaleType } from '../../../../types';
import PlainViewHost from '../PlainViewHost';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('PlainViewHost', () => {
  it('mounts once, passes new props on and mounts anew for another locale', () => {
    const update = jest.fn();
    const destroy = jest.fn();
    const mount = jest.fn((container: HTMLElement, props: { n: number }) => {
      container.textContent = `mounted with ${props.n}`;
      return { update, destroy };
    });
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (n: number, locale: LocaleType) =>
      act(() =>
        root.render(
          <AppContext.Provider
            value={{ locale, portalCode: '', objectCode: '', apiUrl: '' }}
          >
            <PlainViewHost mount={mount} props={{ n }} />
          </AppContext.Provider>
        )
      );

    render(1, 'nl');
    expect(container.textContent).toBe('mounted with 1');
    render(2, 'nl');
    expect(mount).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenLastCalledWith({ n: 2 });

    render(3, 'en');
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe('mounted with 3');

    act(() => root.unmount());
    expect(destroy).toHaveBeenCalledTimes(2);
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
        <Suspense fallback="Loading">
          <PlainViewHost mount={mount} props={{}} />
          <Widget />
        </Suspense>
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
