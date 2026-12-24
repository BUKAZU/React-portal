import React, { act } from 'react';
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
});
