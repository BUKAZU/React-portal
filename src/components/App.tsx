import React, { useEffect, useRef, useState } from 'react';
import Loading from './icons/loading.svg';

import { mountSearchPage } from './SearchPage/searchPageView';
import { mountCalendarPage } from './CalendarPage/calendarPageView';
import ReviewsPageMount from './ReviewsPage/ReviewsPageMount';
import SafeBooking from './SafeBooking';
import ArticlesPageMount from './ArticlesPage/ArticlesPageMount';
import { mountMapPage } from './MapPage/mapPageView';
import PlainViewHost from './PlainViewHost';
import { ApiError } from './Error';
import ErrorBoundary from './ErrorBoundary';
import { useCurrencyChoice } from './useCurrencyChoice';
import { FiltersType } from './SearchPage/filters/filter_types';
import type { ColorsType, PortalConfig } from '../types';
import { loadPortalSite, type AppPortalSite } from './loadPortalSite';
import { loadTranslations } from '../intl';
import { reportedMessages } from './Error/apiErrorView';
import type { LocaleType } from '../types';

interface Props {
  pageType?: string;
  filters?: FiltersType;
  config: PortalConfig;
}

/**
 * `page` says which settings these are apart from their language, `request`
 * includes it.
 */
type AppState =
  | { status: 'loading' }
  | { status: 'error'; page: string; request: string; error: Error }
  | {
      status: 'ready';
      page: string;
      locale: LocaleType;
      portalSite: AppPortalSite;
    };

/**
 * The page that was asked for, once the portal settings are in. Each boundary
 * has a key, so a page that crashed does not take the next one down with it,
 * and neither does one accommodation the next.
 */
function PortalPage({
  pageType,
  filters,
  config,
  portalSite
}: Props & { portalSite: AppPortalSite }): React.JSX.Element {
  // Kept here, above the pages, so the calendar and the map share it.
  const currency = useCurrencyChoice(portalSite.currencies);
  const { portalCode, objectCode, apiUrl, locale } = config;

  if (pageType === 'articles') {
    return (
      <ErrorBoundary key="articles" resetKey={locale}>
        <ArticlesPageMount
          portalCode={portalCode}
          apiUrl={apiUrl}
          locale={locale}
          currencies={portalSite.currencies}
        />
      </ErrorBoundary>
    );
  }

  if (pageType === 'map') {
    return (
      <ErrorBoundary key="map" resetKey={`${objectCode} ${locale}`}>
        <PlainViewHost
          mount={mountMapPage}
          props={{ portalSite, config, currency }}
        />
        <div dangerouslySetInnerHTML={{ __html: SafeBooking(locale) }} />
      </ErrorBoundary>
    );
  }

  if (!objectCode) {
    return (
      <ErrorBoundary key="search" resetKey={locale}>
        <PlainViewHost
          mount={mountSearchPage}
          props={{
            PortalSite: portalSite,
            config,
            currency,
            options: portalSite.options,
            filters
          }}
        />
      </ErrorBoundary>
    );
  }

  if (pageType === 'reviews') {
    return (
      <ErrorBoundary key="reviews" resetKey={`${objectCode} ${locale}`}>
        <ReviewsPageMount
          objectCode={objectCode}
          portalCode={portalCode}
          apiUrl={apiUrl}
          locale={locale}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary key="calendar" resetKey={`${objectCode} ${locale}`}>
      <PlainViewHost
        mount={mountCalendarPage}
        props={{ portalSite, config, currency }}
      />
      <div dangerouslySetInnerHTML={{ __html: SafeBooking(locale) }} />
    </ErrorBoundary>
  );
}

function App({ pageType, config, filters = {} }: Props): React.JSX.Element {
  const { portalCode, objectCode, apiUrl, locale } = config;
  const [state, setState] = useState<AppState>({ status: 'loading' });

  const isArticlesPage = pageType === 'articles';
  const isSearchPage = !objectCode && !isArticlesPage;
  const isBookingPage =
    !!objectCode && pageType !== 'reviews' && !isArticlesPage;

  // Says which settings were loaded: those of an earlier request must not show
  // the page that is asked for now, not even for the one render before the
  // effect below runs. Only another language keeps the page on screen, so that
  // what the visitor chose and entered survives it.
  const page = JSON.stringify([
    portalCode,
    isSearchPage,
    isBookingPage,
    apiUrl
  ]);
  const request = JSON.stringify([page, locale]);

  // In another language, only the same accommodation and page stay on screen:
  // anything else would first be shown in the old language.
  const subject = JSON.stringify([objectCode, pageType]);
  const onScreen = useRef<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const isShown = (shown: AppState): boolean =>
      shown.status === 'ready' &&
      shown.page === page &&
      onScreen.current !== null;
    setState((shown) => (isShown(shown) ? shown : { status: 'loading' }));

    const translationsPromise = loadTranslations(locale);

    void loadPortalSite({
      portalCode,
      isSearchPage,
      isBookingPage,
      apiUrl,
      locale
    })
      .then(async (portalSite) => {
        await translationsPromise;
        if (!isMounted) {
          return;
        }
        // Read by `t()`, so it changes together with what is on screen.
        window.__localeId__ = locale;
        setState({ status: 'ready', page, locale, portalSite });
      })
      .catch(async (error: unknown) => {
        await translationsPromise;
        if (!isMounted) {
          return;
        }
        const wrappedError =
          error instanceof Error
            ? error
            : new Error('A portal settings request failed');
        setState((shown) => {
          // A page that is there in another language is better than an error.
          if (isShown(shown)) return shown;
          window.__localeId__ = locale;
          return { status: 'error', page, request, error: wrappedError };
        });
        // Once per error, also when `ApiError` shows it.
        reportedMessages(wrappedError);
      });

    return () => {
      isMounted = false;
    };
  }, [request]);

  if (state.status === 'error' && state.request === request) {
    return <ApiError errors={state.error} />;
  }

  if (
    state.status !== 'ready' ||
    state.page !== page ||
    (state.locale !== locale && onScreen.current !== subject)
  ) {
    onScreen.current = null;
    return <Loading />;
  }
  onScreen.current = subject;

  const portalSite = state.portalSite;

  const colors: ColorsType = portalSite.colorsConfiguration;

  const root = document.documentElement;
  root.style.setProperty('--bukazu-discount', colors.discount);
  root.style.setProperty('--bukazu-cell', colors.cell);
  root.style.setProperty('--bukazu-arrival', colors.arrival);
  root.style.setProperty('--bukazu-booked', colors.booked);
  root.style.setProperty('--bukazu-departure', colors.departure);
  root.style.setProperty('--bukazu-button', colors.button);
  root.style.setProperty('--bukazu-button_cta', colors.button_cta);

  return (
    <PortalPage
      pageType={pageType}
      filters={filters}
      config={{ ...config, locale: state.locale }}
      portalSite={portalSite}
    />
  );
}

export default App;
