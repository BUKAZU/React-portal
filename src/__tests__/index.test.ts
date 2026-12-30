import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import Portal from '../index';
import { loadMap3d } from '../_lib/map3d_loader';

// Only the app is a stand-in, so this covers the wrapper with the real portal.
const mockUpdate = jest.fn();
const mockDestroy = jest.fn();
jest.mock('../components/MapPage/map3d', () => ({ mountMap3d: jest.fn() }));
jest.mock('../components/appView', () => ({
  mountApp: (container: HTMLElement) => {
    container.textContent = 'the app';
    return { update: mockUpdate, destroy: mockDestroy };
  }
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('Portal', () => {
  it('shows the portal in its outermost element and hands it the props', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const props = { portalCode: 'P', objectCode: 'A', locale: 'en' };

    act(() => root.render(createElement(Portal, props)));
    // Sites style this element as a direct child of their own.
    const node = container.firstElementChild!;
    expect(node.outerHTML).toBe('<div class="bu-portal">the app</div>');

    act(() => root.render(createElement(Portal, { ...props, locale: 'nl' })));
    expect(container.firstElementChild).toBe(node);
    expect(mockUpdate.mock.lastCall![0].config.locale).toBe('nl');

    act(() => root.unmount());
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it('shows what is wrong and recovers from it', () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (portalCode: string) =>
      act(() =>
        root.render(
          createElement(Portal, { portalCode, objectCode: 'A', locale: 'en' })
        )
      );

    render('');
    expect(container.textContent).toContain('No portal code is specified');
    render('P');
    expect(container.textContent).toBe('the app');

    act(() => root.unmount());
    consoleError.mockRestore();
  });

  it('can load the 3D map', async () => {
    await expect(loadMap3d()).resolves.toHaveProperty('mountMap3d');
  });
});
