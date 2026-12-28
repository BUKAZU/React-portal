import React, { useEffect, useState } from 'react';
import Loading from './icons/loading.svg';

import SearchPage from './SearchPage/SearchPage';
import { mountCalendarPage } from './CalendarPage/calendarPageView';
import ReviewsPageMount from './ReviewsPage/ReviewsPageMount';
import SafeBooking from './SafeBooking';
import ArticlesPageMount from './ArticlesPage/ArticlesPageMount';
import MapPage from './MapPage/MapPage';
import PlainViewHost from './PlainViewHost';
import { ApiError } from './Error';
import ErrorBoundary from './ErrorBoundary';
import { useCurrencyChoice } from './useCurrencyChoice';
import { FiltersType } from './SearchPage/filters/filter_types';
import type { ColorsType, PortalConfig } from '../types';
import { loadPortalSite, type AppPortalSite } from './loadPortalSite';
import { loadTranslations } from '../intl';

interface Props {
  pageType?: string;
  filters?: FiltersType;
  config: PortalConfig;
}

type AppState =
  | { status: 'loading' }
  | { status: 'error'; request: string; error: Error }
  | { status: 'ready'; request: string; portalSite: AppPortalSite };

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
      <ErrorBoundary key="articles">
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
      <ErrorBoundary key="map" resetKey={objectCode}>
        <MapPage portalSite={portalSite} config={config} currency={currency} />
        <div dangerouslySetInnerHTML={{ __html: SafeBooking(locale) }} />
      </ErrorBoundary>
    );
  }

  if (!objectCode) {
    return (
      <ErrorBoundary key="search">
        <SearchPage
          PortalSite={portalSite}
          config={config}
          currency={currency}
          options={portalSite.options}
          filters={filters}
        />
      </ErrorBoundary>
    );
  }

  if (pageType === 'reviews') {
    return (
      <ErrorBoundary key="reviews" resetKey={objectCode}>
        <ReviewsPageMount
          objectCode={objectCode}
          portalCode={portalCode}
          apiUrl={apiUrl}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary key="calendar" resetKey={objectCode}>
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
  // effect below runs.
  const request = JSON.stringify([
    portalCode,
    isSearchPage,
    isBookingPage,
    apiUrl,
    locale
  ]);

  useEffect(() => {
    let isMounted = true;
    setState({ status: 'loading' });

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
        setState({ status: 'ready', request, portalSite });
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
        setState({ status: 'error', request, error: wrappedError });
      });

    return () => {
      isMounted = false;
    };
  }, [request]);

  if (state.status === 'loading' || state.request !== request) {
    return <Loading />;
  }

  if (state.status === 'error') {
    return <ApiError errors={state.error} />;
  }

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
      config={config}
      portalSite={portalSite}
    />
  );
}

export default App;
