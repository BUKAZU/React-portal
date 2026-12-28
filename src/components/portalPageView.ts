import { el } from '../_lib/dom';
import { createCurrencyStore } from '../_lib/currency_store';
import { whenChanged } from '../_lib/when_changed';
import type { CurrencyChoice } from '../_lib/currencies';
import type { PortalConfig } from '../types';
import { mountArticlesView } from './ArticlesPage/articlesPageView';
import type { MountView, PlainView } from './CalendarPage/formParts/keyedView';
import { mountCalendarPage } from './CalendarPage/calendarPageView';
import { withErrorBoundary } from './Error/errorBoundary';
import type { AppPortalSite } from './loadPortalSite';
import { mountMapPage } from './MapPage/mapPageView';
import { mountReviewsPage } from './ReviewsPage/mountReviewsPage';
import SafeBooking from './SafeBooking';
import type { FiltersType } from './SearchPage/filters/filter_types';
import { mountSearchPage } from './SearchPage/searchPageView';

export interface PortalPageProps {
  pageType?: string;
  filters: FiltersType;
  config: PortalConfig;
  portalSite: AppPortalSite;
}

interface PageProps extends PortalPageProps {
  currency: CurrencyChoice;
}

interface Page {
  mount: MountView<PageProps>;
  /** Shows below the page that booking is secured by BUKAZU. */
  secured: boolean;
}

/**
 * A page that gets its own props out of those of the portal. When it crashed
 * it gets another try once `resetKey` changes.
 */
function definePage<P>(
  mount: MountView<P>,
  propsOf: (props: PageProps) => P,
  resetKey: (props: P) => string,
  secured = false
): Page {
  const guarded = withErrorBoundary(mount, resetKey);
  return {
    secured,
    mount(container, initial) {
      const view = guarded(container, propsOf(initial));
      return {
        update: (props) => view.update(propsOf(props)),
        destroy: view.destroy
      };
    }
  };
}

const accommodationKey = ({ config }: { config: PortalConfig }): string =>
  `${config.objectCode} ${config.locale}`;

const articlesPage = definePage(
  mountArticlesView,
  ({ config: { portalCode, apiUrl, locale }, portalSite }) => ({
    portalCode,
    apiUrl,
    locale,
    currencies: portalSite.currencies
  }),
  (props) => JSON.stringify(props)
);

const mapPage = definePage(
  mountMapPage,
  ({ portalSite, config, currency }) => ({ portalSite, config, currency }),
  accommodationKey,
  true
);

const searchPage = definePage(
  mountSearchPage,
  ({ portalSite, config, currency, filters }) => ({
    PortalSite: portalSite,
    config,
    currency,
    options: portalSite.options,
    filters
  }),
  ({ config }) => config.locale
);

const reviewsPage = definePage(
  mountReviewsPage,
  ({ config }) => ({ config }),
  accommodationKey
);

const calendarPage = definePage(
  mountCalendarPage,
  ({ portalSite, config, currency }) => ({ portalSite, config, currency }),
  accommodationKey,
  true
);

function pageFor({ pageType, config }: PortalPageProps): Page {
  if (pageType === 'articles') return articlesPage;
  if (pageType === 'map') return mapPage;
  if (!config.objectCode) return searchPage;
  return pageType === 'reviews' ? reviewsPage : calendarPage;
}

/**
 * The page that was asked for, once the portal settings are in. The currency
 * is kept here, above the pages, so the calendar and the map share it.
 */
export function mountPortalPage(
  container: HTMLElement,
  initial: PortalPageProps
): PlainView<PortalPageProps> {
  let props = initial;
  let page: Page | null = null;
  let view: PlainView<PageProps> | null = null;

  const pageHost = el('div', { style: 'display: contents' });
  const securedHost = el('div');
  const whenLocaleChanged = whenChanged();
  const currencyOf = createCurrencyStore(() => draw());
  container.replaceChildren(pageHost);

  function draw(): void {
    const next = pageFor(props);
    const pageProps = {
      ...props,
      currency: currencyOf(props.portalSite.currencies)
    };
    if (view && next === page) {
      view.update(pageProps);
    } else {
      view?.destroy();
      page = next;
      view = next.mount(pageHost, pageProps);
    }

    const { locale } = props.config;
    whenLocaleChanged([locale], () => {
      securedHost.innerHTML = SafeBooking(locale);
    });
    if (!next.secured) securedHost.remove();
    else if (!securedHost.parentNode) container.append(securedHost);
  }
  draw();

  return {
    update(next) {
      props = next;
      draw();
    },
    destroy() {
      view?.destroy();
      container.replaceChildren();
    }
  };
}
