import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Portal from '../index';
import { initSentry, reportMessage, setSentryContext } from '../_lib/sentry';

const mockApp = jest.fn();
jest.mock('../components/appView', () => ({
  mountApp: (node: HTMLElement, props: unknown) => {
    mockApp(props);
    node.innerHTML = '<div data-testid="app"></div>';
    return { update: mockApp, destroy: () => node.replaceChildren() };
  }
}));
jest.mock('../_lib/sentry', () => ({
  ...jest.requireActual('../_lib/sentry'),
  initSentry: jest.fn(),
  reportMessage: jest.fn(),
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

  it.each([
    ['pt-BR', "Locale 'pt-BR' is not supported, defaulting to English"],
    [undefined, 'No locale is set; defaulting to English.']
  ])('warns that the locale %s becomes English', async (locale, warning) => {
    const consoleWarn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    await render({ locale });

    expect(consoleWarn).toHaveBeenCalledWith(warning);
    expect(mockApp.mock.lastCall![0].config.locale).toBe('en');
    consoleWarn.mockRestore();
  });

  it('shows the integration error instead of the app', async () => {
    const message = 'No portal code is specified, so portal is not working';
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    await render({ portalCode: '' });

    expect(mockApp).not.toHaveBeenCalled();
    expect(container.querySelector('li')!.textContent).toBe(message);
    expect(reportMessage).toHaveBeenCalledWith(message);
    // The report has to say which portal it is about.
    expect(
      (setSentryContext as jest.Mock).mock.invocationCallOrder[0]
    ).toBeLessThan((reportMessage as jest.Mock).mock.invocationCallOrder[0]);

    await render({ portalCode: '' });
    expect(reportMessage).toHaveBeenCalledTimes(1);

    await render();
    expect(mockApp).toHaveBeenCalled();
    expect(container.querySelector('li')).toBeNull();
    consoleError.mockRestore();
  });
});
