import { mountPortal, type PortalProps } from '../portal';
import { initSentry, reportMessage, setSentryContext } from '../_lib/sentry';

const mockApp = jest.fn();
const mockMounted = jest.fn();
const mockDestroyed = jest.fn();
jest.mock('../components/appView', () => ({
  mountApp: (node: HTMLElement, props: unknown) => {
    mockApp(props);
    mockMounted();
    node.innerHTML = '<div data-testid="app"></div>';
    return { update: mockApp, destroy: mockDestroyed };
  }
}));
jest.mock('../_lib/sentry', () => ({
  ...jest.requireActual('../_lib/sentry'),
  initSentry: jest.fn(),
  reportMessage: jest.fn(),
  setSentryContext: jest.fn()
}));

let container: HTMLDivElement;
let portal: ReturnType<typeof mountPortal> | null;

beforeEach(() => {
  jest.clearAllMocks();
  container = document.createElement('div');
  portal = null;
});

/** Mounts the portal, or gives the one that is there other props. */
function render(props: Partial<PortalProps> = {}): void {
  const all = { portalCode: 'P', objectCode: 'A', ...props };
  if (portal) portal.update(all);
  else portal = mountPortal(container, all);
}

describe('mountPortal', () => {
  it('hands the app what the embedding page asked for', () => {
    const filters = { persons_min: '2' };
    render({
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

  it('uses the production API unless told otherwise', () => {
    render({ locale: 'en' });

    expect(mockApp.mock.lastCall![0].config.apiUrl).toBe(
      'https://api.bukazu.com'
    );
  });

  it('starts Sentry only when it gets a DSN', () => {
    render({ locale: 'en' });
    expect(initSentry).not.toHaveBeenCalled();
    expect(setSentryContext).toHaveBeenCalledWith({
      portalCode: 'P',
      objectCode: 'A',
      locale: 'en'
    });

    render({ locale: 'en', sentryDsn: 'https://key@sentry.test/1' });
    expect(initSentry).toHaveBeenCalledWith('https://key@sentry.test/1');
  });

  it.each([
    ['pt-BR', "Locale 'pt-BR' is not supported, defaulting to English"],
    [undefined, 'No locale is set; defaulting to English.']
  ])('warns that the locale %s becomes English', (locale, warning) => {
    const consoleWarn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    render({ locale });

    expect(consoleWarn).toHaveBeenCalledWith(warning);
    expect(mockApp.mock.lastCall![0].config.locale).toBe('en');
    consoleWarn.mockRestore();
  });

  it('shows the integration error instead of the app', () => {
    const message = 'No portal code is specified, so portal is not working';
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    render({ portalCode: '' });

    expect(mockApp).not.toHaveBeenCalled();
    expect(container.querySelector('li')!.textContent).toBe(message);
    expect(reportMessage).toHaveBeenCalledWith(message);
    // The report has to say which portal it is about.
    expect(
      (setSentryContext as jest.Mock).mock.invocationCallOrder[0]
    ).toBeLessThan((reportMessage as jest.Mock).mock.invocationCallOrder[0]);

    render({ portalCode: '' });
    expect(reportMessage).toHaveBeenCalledTimes(1);

    render();
    expect(mockApp).toHaveBeenCalled();
    expect(container.querySelector('li')).toBeNull();
    consoleError.mockRestore();
  });

  it('updates the app in place and says once what is wrong', () => {
    const consoleWarn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    const filters = {};
    render({ locale: 'xx', filters });
    const node = container.querySelector('.bu-portal');
    render({ locale: 'xx', filters, api_url: 'https://other.test' });

    expect(container.querySelector('.bu-portal')).toBe(node);
    expect(mockMounted).toHaveBeenCalledTimes(1);
    expect(mockApp.mock.lastCall![0].config.apiUrl).toBe('https://other.test');
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(setSentryContext).toHaveBeenCalledTimes(1);
    consoleWarn.mockRestore();
  });

  it('closes the app for an error, and shows the errors of now', () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    render({ locale: 'en' });
    render({ locale: 'en', portalCode: '' });
    expect(mockDestroyed).toHaveBeenCalledTimes(1);

    render({ locale: 'en', pageType: 'nope' });
    expect(container.textContent).toContain("'nope' is not a valid page");
    expect(container.textContent).not.toContain('No portal code');
    expect(reportMessage).toHaveBeenCalledTimes(2);

    portal!.destroy();
    expect(container.childNodes).toHaveLength(0);
    expect(mockDestroyed).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it('cleans up the app', () => {
    render({ locale: 'en' });
    portal!.destroy();

    expect(mockDestroyed).toHaveBeenCalledTimes(1);
    expect(container.childNodes).toHaveLength(0);
  });
});
