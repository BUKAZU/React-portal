import { loadTranslations } from '../intl';
import { el } from '../_lib/dom';
import type { LocaleType, PortalConfig } from '../types';
import type { PlainView } from './CalendarPage/formParts/keyedView';
import { createApiError, reportedMessages } from './Error/apiErrorView';
import { loadingIcon } from './icons/plain';
import { loadPortalSite, type AppPortalSite } from './loadPortalSite';
import { mountPortalPage, type PortalPageProps } from './portalPageView';
import type { FiltersType } from './SearchPage/filters/filter_types';

export interface AppProps {
  pageType?: string;
  filters?: FiltersType;
  config: PortalConfig;
}

/** What to load for the props, and what they show. */
interface Asked {
  isSearchPage: boolean;
  isBookingPage: boolean;
  /** Says which settings are needed, apart from their language. */
  settings: string;
  /** `settings` and the language. */
  request: string;
  /** Which accommodation and page this is about. */
  subject: string;
}

type AppState =
  | { status: 'loading' }
  | { status: 'error'; request: string; message: HTMLElement }
  | {
      status: 'ready';
      settings: string;
      locale: LocaleType;
      portalSite: AppPortalSite;
    };

const COLORS = [
  'discount',
  'cell',
  'arrival',
  'booked',
  'departure',
  'button',
  'button_cta'
] as const;

function askedFor({ pageType, config }: AppProps): Asked {
  const { portalCode, objectCode, apiUrl, locale } = config;
  const isArticlesPage = pageType === 'articles';
  const isSearchPage = !objectCode && !isArticlesPage;
  const isBookingPage =
    !!objectCode && pageType !== 'reviews' && !isArticlesPage;
  const settings = JSON.stringify([
    portalCode,
    isSearchPage,
    isBookingPage,
    apiUrl
  ]);

  return {
    isSearchPage,
    isBookingPage,
    settings,
    request: JSON.stringify([settings, locale]),
    subject: JSON.stringify([objectCode, pageType])
  };
}

/**
 * The portal: loads its settings and shows the page that was asked for.
 *
 * Settings of an earlier request never show the page that is asked for now.
 * Only another language keeps the page on screen while it loads, so that what
 * the visitor chose and entered survives it.
 */
export function mountApp(
  container: HTMLElement,
  initial: AppProps
): PlainView<AppProps> {
  let props = initial;
  let asked = askedFor(initial);
  let state: AppState = { status: 'loading' };
  /** Counts the requests, so the answer to an earlier one is ignored. */
  let latest = 0;
  let isLoading = false;
  let page: PlainView<PortalPageProps> | null = null;
  /** The subject of the page on screen; null when there is no page. */
  let onScreen: string | null = null;

  const spinner = el('div', { style: 'display: contents' }, loadingIcon());

  function closePage(): void {
    page?.destroy();
    page = null;
    onScreen = null;
  }

  function showInstead(node: HTMLElement): void {
    closePage();
    if (node.parentNode !== container) container.replaceChildren(node);
  }

  function showPage(
    { locale, portalSite }: Extract<AppState, { status: 'ready' }>,
    subject: string
  ): void {
    COLORS.forEach((name) =>
      document.documentElement.style.setProperty(
        `--bukazu-${name}`,
        portalSite.colorsConfiguration[name]
      )
    );

    const pageProps: PortalPageProps = {
      pageType: props.pageType,
      filters: props.filters ?? {},
      config: { ...props.config, locale },
      portalSite
    };
    if (page) page.update(pageProps);
    else page = mountPortalPage(container, pageProps);
    onScreen = subject;
  }

  function draw(): void {
    if (state.status === 'error' && state.request === asked.request) {
      showInstead(state.message);
      return;
    }
    if (
      state.status === 'ready' &&
      state.settings === asked.settings &&
      // In another language only the same accommodation and page stay: anything
      // else would first be shown in the old language.
      (state.locale === props.config.locale || onScreen === asked.subject)
    ) {
      showPage(state, asked.subject);
      return;
    }
    showInstead(spinner);
  }

  async function load(): Promise<void> {
    const mine = ++latest;
    const { isSearchPage, isBookingPage, settings, request } = asked;
    const { portalCode, apiUrl, locale } = props.config;
    isLoading = true;
    if (onScreen === null) state = { status: 'loading' };

    const translations = loadTranslations(locale);
    let portalSite: AppPortalSite | null = null;
    let failure: unknown;
    try {
      portalSite = await loadPortalSite({
        portalCode,
        isSearchPage,
        isBookingPage,
        apiUrl,
        locale
      });
    } catch (error) {
      failure = error;
    }
    await translations;
    if (mine !== latest) return;
    isLoading = false;

    const error =
      failure instanceof Error
        ? failure
        : new Error('A portal settings request failed');
    if (!portalSite && onScreen !== null) {
      // A page that is there in another language is better than an error.
      reportedMessages(error);
      return;
    }

    // Read by `t()`, so it changes together with what is on screen.
    window.__localeId__ = locale;
    state = portalSite
      ? { status: 'ready', settings, locale, portalSite }
      : { status: 'error', request, message: createApiError(error) };
    draw();
  }

  draw();
  void load();

  return {
    update(next) {
      const { request } = asked;
      props = next;
      asked = askedFor(next);
      draw();
      // Nothing to show and nothing under way: an earlier language failed to
      // load, and the page that was kept because of that is gone now.
      const isStuck =
        onScreen === null && !isLoading && state.status === 'ready';
      if (asked.request !== request || isStuck) void load();
    },
    destroy() {
      latest += 1;
      closePage();
      container.replaceChildren();
    }
  };
}
