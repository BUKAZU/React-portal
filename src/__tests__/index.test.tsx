import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Portal from '../index';
import { initSentry, setSentryContext } from '../_lib/sentry';

const mockApp = jest.fn();
jest.mock('../components/App', () => (props: unknown) => {
  mockApp(props);
  return <div data-testid="app" />;
});
jest.mock('../_lib/sentry', () => ({
  ...jest.requireActual('../_lib/sentry'),
  initSentry: jest.fn(),
  setSentryContext: jest.fn()
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  jest.clearAllMocks();
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => act(() => root.unmount()));

function render(props: Partial<React.ComponentProps<typeof Portal>> = {}) {
  return act(async () =>
    root.render(<Portal portalCode="P" objectCode="A" {...props} />)
  );
}

describe('Portal', () => {
  it('hands the app what the embedding page asked for', async () => {
    const filters = { persons_min: '2' };
    await render({
      pageType: 'reviews',
      locale: 'en',
      filters,
      api_url: 'https://api.test'
    });

    expect(
      container.querySelector('.bu-portal [data-testid="app"]')
    ).not.toBeNull();
    expect(mockApp).toHaveBeenCalledWith({
      pageType: 'reviews',
      filters,
      config: {
        portalCode: 'P',
        objectCode: 'A',
        locale: 'en',
        apiUrl: 'https://api.test'
      }
    });
    // App changes it, together with what is on screen.
    expect(window.__localeId__).toBeUndefined();
  });

  it('uses the production API unless told otherwise', async () => {
    await render({ locale: 'en' });

    expect(mockApp.mock.lastCall![0].config.apiUrl).toBe(
      'https://api.bukazu.com'
    );
  });

  it('starts Sentry only when it gets a DSN', async () => {
    await render({ locale: 'en' });
    expect(initSentry).not.toHaveBeenCalled();
    expect(setSentryContext).toHaveBeenCalledWith({
      portalCode: 'P',
      objectCode: 'A',
      locale: 'en'
    });

    await render({ locale: 'en', sentryDsn: 'https://key@sentry.test/1' });
    expect(initSentry).toHaveBeenCalledWith('https://key@sentry.test/1');
  });

  it('shows the integration error instead of the app', async () => {
    await render({ portalCode: '' });

    expect(mockApp).not.toHaveBeenCalled();
    expect(container.textContent).not.toBe('');
  });
});
