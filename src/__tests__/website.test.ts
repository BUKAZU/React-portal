/**
 * Tests for src/website.ts
 *
 * The module auto-initialises on import when the DOM is ready. These tests
 * exercise `mountPortal` (the per-element mount helper) and `init` (the
 * document-wide scanner) independently by mocking the portal itself.
 */

// ---------------------------------------------------------------------------
// Mocks – must be declared before importing the module under test so that Jest
// hoists them before any module-level side-effects execute.
// ---------------------------------------------------------------------------

const mockUpdate = jest.fn();
const mockMount = jest.fn((_element: HTMLElement, _props: object) => ({
  update: mockUpdate,
  destroy: jest.fn()
}));

const mockReportError = jest.fn();
jest.mock('../_lib/sentry', () => ({
  reportError: (error: Error) => mockReportError(error)
}));

jest.mock('../portal', () => ({
  mountPortal: (element: HTMLElement, props: object) =>
    mockMount(element, props)
}));

// ---------------------------------------------------------------------------
// Import the module under test AFTER mocks are set up.
// ---------------------------------------------------------------------------

import { mountPortal, init, version } from '../website';
import { pageConsent, resetConsentHosts } from '../_lib/consent';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeElement(attrs: Record<string, string | null> = {}): HTMLElement {
  const el = document.createElement('div');
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== null) {
      el.setAttribute(key, value);
    }
  }
  return el;
}

/**
 * Forgets the copy of the bundle that currently owns the page, so a module
 * reload behaves like the first copy to run on a fresh page.
 */
function forgetOwner(): void {
  delete (globalThis as { __bukazuPortal__?: unknown }).__bukazuPortal__;
}

/** Reloads the module under test as if a second copy of the bundle ran. */
function loadAnotherCopy(): typeof import('../website') {
  jest.resetModules();
  return require('../website') as typeof import('../website');
}

/** The props of the portal that was mounted last. */
function lastPortalProps(): Record<string, unknown> {
  return mockMount.mock.lastCall![1] as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Tests: mountPortal
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
  document.body.innerHTML = '';
});

describe('mountPortal – attribute parsing', () => {
  it('passes portal-code and object-code attributes as props', () => {
    const el = makeElement({ 'portal-code': 'ABC', 'object-code': 'OBJ1' });
    mountPortal(el);

    expect(mockMount).toHaveBeenCalledWith(el, expect.anything());
    const props = lastPortalProps();
    expect(props.portalCode).toBe('ABC');
    expect(props.objectCode).toBe('OBJ1');
  });

  it('defaults portalCode and objectCode to empty strings when attributes are absent', () => {
    const el = makeElement({});
    mountPortal(el);

    const props = lastPortalProps();
    expect(props.portalCode).toBe('');
    expect(props.objectCode).toBe('');
  });

  it('passes the page attribute as pageType', () => {
    const el = makeElement({ 'portal-code': 'X', page: 'reviews' });
    mountPortal(el);

    expect(lastPortalProps().pageType).toBe('reviews');
  });

  it('passes undefined for pageType when the page attribute is absent', () => {
    const el = makeElement({ 'portal-code': 'X' });
    mountPortal(el);

    expect(lastPortalProps().pageType).toBeUndefined();
  });

  // The WordPress plugin renders page="" and object-code="" for the calendar
  // module, so a present-but-empty attribute must stay an empty string rather
  // than becoming undefined.
  it('keeps present-but-empty page and object-code attributes as empty strings', () => {
    const el = makeElement({
      'portal-code': 'X',
      'object-code': '',
      page: ''
    });
    mountPortal(el);

    const props = lastPortalProps();
    expect(props.objectCode).toBe('');
    expect(props.pageType).toBe('');
  });
});

describe('mountPortal – locale handling', () => {
  // The language attribute is handed to the portal verbatim; normalisation (BCP-47
  // tags, casing, the fallback to English) is its job and is covered by
  // src/_lib/__tests__/locale.test.ts.
  it.each(['en', 'nl', 'de', 'fr', 'es', 'it'])(
    'passes supported locale "%s" through unchanged',
    (locale) => {
      const el = makeElement({ 'portal-code': 'X', language: locale });
      mountPortal(el);

      expect(lastPortalProps().locale).toBe(locale);
    }
  );

  it.each(['nl-NL', 'de_DE', 'EN'])(
    'passes the full locale tag "%s" through for Portal to normalise',
    (locale) => {
      const el = makeElement({ 'portal-code': 'X', language: locale });
      mountPortal(el);

      expect(lastPortalProps().locale).toBe(locale);
    }
  );

  it('passes undefined when the language attribute is absent', () => {
    const el = makeElement({ 'portal-code': 'X' });
    mountPortal(el);

    expect(lastPortalProps().locale).toBeUndefined();
  });

  it('passes an unrecognised language value through for Portal to reject', () => {
    const el = makeElement({ 'portal-code': 'X', language: 'xx' });
    mountPortal(el);

    expect(lastPortalProps().locale).toBe('xx');
  });
});

describe('mountPortal – Sentry DSN', () => {
  const BAKED_DSN = 'https://baked@o0.ingest.sentry.io/1';
  const originalDsn = __SENTRY_DSN__;

  function setBakedDsn(dsn: string): void {
    (globalThis as unknown as { __SENTRY_DSN__: string }).__SENTRY_DSN__ = dsn;
  }

  afterEach(() => {
    setBakedDsn(originalDsn);
  });

  it('prefers the sentry-dsn attribute over the baked-in DSN', () => {
    setBakedDsn(BAKED_DSN);
    const el = makeElement({
      'portal-code': 'X',
      'sentry-dsn': 'https://attr@o0.ingest.sentry.io/2'
    });
    mountPortal(el);

    expect(lastPortalProps().sentryDsn).toBe(
      'https://attr@o0.ingest.sentry.io/2'
    );
  });

  it('uses the baked-in DSN when the attribute is absent', () => {
    setBakedDsn(BAKED_DSN);
    const el = makeElement({ 'portal-code': 'X' });
    mountPortal(el);

    expect(lastPortalProps().sentryDsn).toBe(BAKED_DSN);
  });

  it('uses the baked-in DSN when the attribute is present but empty', () => {
    setBakedDsn(BAKED_DSN);
    const el = makeElement({ 'portal-code': 'X', 'sentry-dsn': '' });
    mountPortal(el);

    expect(lastPortalProps().sentryDsn).toBe(BAKED_DSN);
  });

  it.each(['off', 'none'])(
    'disables reporting when sentry-dsn is "%s"',
    (value) => {
      setBakedDsn(BAKED_DSN);
      const el = makeElement({ 'portal-code': 'X', 'sentry-dsn': value });
      mountPortal(el);

      expect(lastPortalProps().sentryDsn).toBeUndefined();
    }
  );

  it('passes undefined when neither the attribute nor the baked DSN is set', () => {
    setBakedDsn('');
    const el = makeElement({ 'portal-code': 'X' });
    mountPortal(el);

    expect(lastPortalProps().sentryDsn).toBeUndefined();
  });
});

describe('mountPortal – filters parsing', () => {
  it('parses a valid JSON filters attribute', () => {
    const filters = { persons_min: '2', arrival_date: '2024-07-01' };
    const el = makeElement({
      'portal-code': 'X',
      filters: JSON.stringify(filters)
    });
    mountPortal(el);

    expect(lastPortalProps().filters).toEqual(filters);
  });

  it('defaults to an empty object when the filters attribute is absent', () => {
    const el = makeElement({ 'portal-code': 'X' });
    mountPortal(el);

    expect(lastPortalProps().filters).toEqual({});
  });

  it('defaults to an empty object when the filters attribute contains invalid JSON', () => {
    const el = makeElement({ 'portal-code': 'X', filters: 'not-json' });
    mountPortal(el);

    expect(lastPortalProps().filters).toEqual({});
  });

  it('defaults to an empty object when the filters attribute is a JSON array', () => {
    const el = makeElement({ 'portal-code': 'X', filters: '["a","b"]' });
    mountPortal(el);

    expect(lastPortalProps().filters).toEqual({});
  });

  it('defaults to an empty object when the filters attribute is a JSON null', () => {
    const el = makeElement({ 'portal-code': 'X', filters: 'null' });
    mountPortal(el);

    expect(lastPortalProps().filters).toEqual({});
  });

  it('defaults to an empty object when the filters attribute is a JSON number', () => {
    const el = makeElement({ 'portal-code': 'X', filters: '42' });
    mountPortal(el);

    expect(lastPortalProps().filters).toEqual({});
  });
});

// ---------------------------------------------------------------------------
// Tests: init
// ---------------------------------------------------------------------------

describe('init', () => {
  it('mounts a portal on every .bukazu-app element in the document', () => {
    const el1 = makeElement({ 'portal-code': 'P1' });
    el1.className = 'bukazu-app';
    const el2 = makeElement({ 'portal-code': 'P2' });
    el2.className = 'bukazu-app';
    document.body.appendChild(el1);
    document.body.appendChild(el2);

    init();

    expect(mockMount).toHaveBeenCalledWith(el1, expect.anything());
    expect(mockMount).toHaveBeenCalledWith(el2, expect.anything());
    expect(mockMount).toHaveBeenCalledTimes(2);

    el1.remove();
    el2.remove();
  });

  it('does nothing when the document has no host element at all', () => {
    init();

    expect(mockMount).not.toHaveBeenCalled();
  });

  it('falls back to #bukazu-app when no element carries the class', () => {
    const el = makeElement({ 'portal-code': 'BY_ID' });
    el.id = 'bukazu-app';
    document.body.appendChild(el);

    init();

    expect(mockMount).toHaveBeenCalledWith(el, expect.anything());
    expect(mockMount).toHaveBeenCalledTimes(1);
  });

  it('ignores #bukazu-app when class-based hosts exist', () => {
    const byClass = makeElement({ 'portal-code': 'BY_CLASS' });
    byClass.className = 'bukazu-app';
    const byId = makeElement({ 'portal-code': 'BY_ID' });
    byId.id = 'bukazu-app';
    document.body.appendChild(byClass);
    document.body.appendChild(byId);

    init();

    expect(mockMount).toHaveBeenCalledWith(byClass, expect.anything());
    expect(mockMount).not.toHaveBeenCalledWith(byId, expect.anything());
    expect(mockMount).toHaveBeenCalledTimes(1);
  });

  it('mounts an element that carries both the class and the id only once', () => {
    const el = makeElement({ 'portal-code': 'BOTH' });
    el.className = 'bukazu-app';
    el.id = 'bukazu-app';
    document.body.appendChild(el);

    init();

    expect(mockMount).toHaveBeenCalledTimes(1);
  });
});

describe('init – a host that fails', () => {
  it('reports it and still mounts the others', () => {
    const error = new Error('broken');
    mockMount.mockImplementationOnce(() => {
      throw error;
    });
    const hosts = ['P1', 'P2'].map((code) => {
      const el = makeElement({ 'portal-code': code });
      el.className = 'bukazu-app';
      document.body.appendChild(el);
      return el;
    });

    init();

    expect(mockReportError).toHaveBeenCalledWith(error);
    expect(mockMount).toHaveBeenLastCalledWith(hosts[1], expect.anything());
  });
});

// ---------------------------------------------------------------------------
// Tests: double-mount prevention
// ---------------------------------------------------------------------------

describe('mountPortal – double-mount prevention', () => {
  it('updates the portal when called twice on the same element', () => {
    const el = makeElement({ 'portal-code': 'X' });
    mountPortal(el);
    mountPortal(el);

    expect(mockMount).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });
});

describe('mountPortal – tracking consent', () => {
  let host: HTMLElement;

  beforeEach(() => {
    resetConsentHosts();
    // Not a .bukazu-app host, so only the mount registers it.
    host = makeElement({ 'portal-code': 'X', 'data-consent': 'true' });
    document.body.appendChild(host);
  });

  afterEach(() => {
    host.remove();
  });

  it('grants page consent while a mounted host has data-consent="true"', () => {
    expect(pageConsent()).toBe(false);

    mountPortal(host);

    expect(pageConsent()).toBe(true);
  });

  it('withdraws consent when the attribute is removed after mount', () => {
    mountPortal(host);
    host.removeAttribute('data-consent');

    expect(pageConsent()).toBe(false);
  });

  it('is not consented after a remount without the attribute', () => {
    mountPortal(host);
    host.removeAttribute('data-consent');
    mountPortal(host);

    expect(pageConsent()).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Tests: version export and the cross-instance registry
// ---------------------------------------------------------------------------

describe('version', () => {
  it('exposes the version baked in at build time', () => {
    expect(version).toBe(__PORTAL_VERSION__);
  });
});

describe('page ownership across bundle copies', () => {
  // A page can load the bundle twice (a hand-placed <script> next to the one a
  // CMS plugin enqueues). Each copy only knows the portals it mounted itself, so
  // the second one must hand everything to the first instead of mounting over
  // what is there.
  it('lets a later copy mount through the first copy without a second portal', () => {
    const el = makeElement({ 'portal-code': 'X' });
    mountPortal(el);

    const reloaded = loadAnotherCopy();
    reloaded.mountPortal(el);

    expect(mockMount).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('does not boot a later copy on import even when the document is parsed', () => {
    const el = makeElement({ 'portal-code': 'X' });
    el.className = 'bukazu-app';
    document.body.appendChild(el);

    loadAnotherCopy();

    expect(mockMount).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('forwards init from a later copy to the owning copy', () => {
    const el = makeElement({ 'portal-code': 'X' });
    el.className = 'bukazu-app';
    document.body.appendChild(el);

    const reloaded = loadAnotherCopy();
    reloaded.init();

    expect(mockMount).toHaveBeenCalledTimes(1);
    expect(mockMount).toHaveBeenCalledWith(el, expect.anything());
  });

  it('registers the first copy as the owner of the page', () => {
    const owner = (globalThis as { __bukazuPortal__?: { version: string } })
      .__bukazuPortal__;

    expect(owner?.version).toBe(version);
  });
});

// ---------------------------------------------------------------------------
// Tests: auto-initialisation on import
// ---------------------------------------------------------------------------

describe('auto-initialisation', () => {
  /** Overrides the read-only `document.readyState` getter for one test. */
  function withReadyState(state: DocumentReadyState, run: () => void): void {
    const descriptor = Object.getOwnPropertyDescriptor(
      Document.prototype,
      'readyState'
    );
    Object.defineProperty(document, 'readyState', {
      configurable: true,
      get: () => state
    });
    try {
      run();
    } finally {
      delete (document as unknown as Record<string, unknown>).readyState;
      if (descriptor) {
        Object.defineProperty(Document.prototype, 'readyState', descriptor);
      }
    }
  }

  it('waits for DOMContentLoaded when the document is still loading', () => {
    const addEventListener = jest.spyOn(document, 'addEventListener');

    withReadyState('loading', () => {
      forgetOwner();
      loadAnotherCopy();
    });

    expect(addEventListener).toHaveBeenCalledWith(
      'DOMContentLoaded',
      expect.any(Function)
    );
    expect(mockMount).not.toHaveBeenCalled();

    // The registered listener is the real `init`, so firing it mounts.
    const listener = addEventListener.mock.calls.find(
      ([type]) => type === 'DOMContentLoaded'
    )?.[1] as () => void;
    const el = makeElement({ 'portal-code': 'DEFERRED' });
    el.className = 'bukazu-app';
    document.body.appendChild(el);
    listener();

    expect(mockMount).toHaveBeenCalledWith(el, expect.anything());
    addEventListener.mockRestore();
  });

  it('mounts immediately when the document is already parsed', () => {
    const el = makeElement({ 'portal-code': 'IMMEDIATE' });
    el.className = 'bukazu-app';
    document.body.appendChild(el);

    withReadyState('complete', () => {
      forgetOwner();
      loadAnotherCopy();
    });

    expect(mockMount).toHaveBeenCalledWith(el, expect.anything());
  });
});

describe('the 3D map', () => {
  it('is loaded from the folder the bundle came from', () => {
    const script = document.createElement('script');
    script.src = 'https://cdn.test/static/main.js';
    const currentScript = jest
      .spyOn(document, 'currentScript', 'get')
      .mockReturnValue(script);
    loadAnotherCopy();
    const { loadMap3d } =
      require('../_lib/map3d_loader') as typeof import('../_lib/map3d_loader');
    void loadMap3d();

    const added = document.head.querySelector<HTMLScriptElement>(
      'script[src*="bukazu-map3d.js"]'
    )!;
    expect(added.src).toContain('https://cdn.test/static/bukazu-map3d.js?v=');
    added.remove();
    currentScript.mockRestore();
  });
});
