import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import Portal from '../index';

const mockMount = jest.fn();
const mockUpdate = jest.fn();
const mockDestroy = jest.fn();
jest.mock('../portal', () => ({
  mountPortal: (container: HTMLElement, props: unknown) => {
    mockMount(props);
    container.textContent = 'the portal';
    return { update: mockUpdate, destroy: mockDestroy };
  }
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('Portal', () => {
  it('shows the plain portal and hands it the props', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const props = { portalCode: 'P', objectCode: 'A', locale: 'en' };

    act(() => root.render(createElement(Portal, props)));
    expect(container.textContent).toBe('the portal');
    expect(mockMount).toHaveBeenCalledWith(props);

    act(() => root.render(createElement(Portal, { ...props, locale: 'nl' })));
    expect(mockMount).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenLastCalledWith({ ...props, locale: 'nl' });

    act(() => root.unmount());
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });
});
