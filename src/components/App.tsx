import React, { useContext, useEffect, useState } from 'react';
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
import { AppContext } from './AppContext';
import { CurrencyProvider, useCurrency } from './CurrencyContext';
import { FiltersType } from './SearchPage/filters/filter_types';
import { ColorsType } from '../types';
import { loadPortalSite, type AppPortalSite } from './loadPortalSite';
import { loadTranslations } from '../intl';

interface Props {
  pageType?: string;
  filters?: FiltersType;
  locale: string;
}

type AppState =
  | { status: 'loading' }
  | { status: 'error'; error: Error }
  | { status: 'ready'; portalSite: AppPortalSite };

/** Gives the plain calendar page the currency it shares with the map. */
function CalendarPage({
  portalSite
}: {
  portalSite: AppPortalSite;
}): React.JSX.Element {
  const { apiUrl, locale, portalCode, objectCode } = useContext(AppContext);
  return (
    <PlainViewHost
      mount={mountCalendarPage}
      props={{
        portalSite,
        config: { apiUrl, locale, portalCode, objectCode },
        currency: useCurrency()
      }}
    />
  );
}

function App({ pageType, locale, filters = {} }: Props): JSX.Element {
  const {
    portalCode,
    objectCode,
    apiUrl,
    locale: contextLocale
  } = useContext(AppContext);
  const [state, setState] = useState<AppState>({ status: 'loading' });

  const isArticlesPage = pageType === 'articles';
  const isSearchPage = !objectCode && !isArticlesPage;
  const isBookingPage =
    !!objectCode && pageType !== 'reviews' && !isArticlesPage;

  useEffect(() => {
    let isMounted = true;
    setState({ status: 'loading' });

    const translationsPromise = loadTranslations(contextLocale);

    void loadPortalSite({
      portalCode,
      isSearchPage,
      isBookingPage,
      apiUrl,
      locale: contextLocale
    })
      .then(async (portalSite) => {
        await translationsPromise;
        if (!isMounted) {
          return;
        }
        setState({ status: 'ready', portalSite });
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
        setState({ status: 'error', error: wrappedError });
      });

    return () => {
      isMounted = false;
    };
  }, [portalCode, isSearchPage, isBookingPage, apiUrl, contextLocale]);

  if (state.status === 'loading') {
    return <Loading />;
  }

  if (state.status === 'error') {
    return <ApiError errors={state.error} />;
  }

  const portalSite = state.portalSite;

  let options = portalSite.options;
  const colors: ColorsType = portalSite.colorsConfiguration;

  const root = document.documentElement;
  root.style.setProperty('--bukazu-discount', colors.discount);
  root.style.setProperty('--bukazu-cell', colors.cell);
  root.style.setProperty('--bukazu-arrival', colors.arrival);
  root.style.setProperty('--bukazu-booked', colors.booked);
  root.style.setProperty('--bukazu-departure', colors.departure);
  root.style.setProperty('--bukazu-button', colors.button);
  root.style.setProperty('--bukazu-button_cta', colors.button_cta);

  let page;

  if (isArticlesPage) {
    page = (
      <ErrorBoundary>
        <ArticlesPageMount
          portalCode={portalCode}
          apiUrl={apiUrl}
          locale={contextLocale}
          currencies={portalSite.currencies}
        />
      </ErrorBoundary>
    );
  } else if (pageType === 'map') {
    page = (
      <ErrorBoundary>
        <MapPage portalSite={portalSite} />
        <div dangerouslySetInnerHTML={{ __html: SafeBooking(locale) }} />
      </ErrorBoundary>
    );
  } else if (objectCode && objectCode !== null && pageType !== 'reviews') {
    page = (
      <ErrorBoundary>
        <CalendarPage portalSite={portalSite} />
        <div dangerouslySetInnerHTML={{ __html: SafeBooking(locale) }} />
      </ErrorBoundary>
    );
  } else if (objectCode && objectCode !== null && pageType === 'reviews') {
    page = (
      <ReviewsPageMount
        objectCode={objectCode}
        portalCode={portalCode}
        apiUrl={apiUrl}
      />
    );
  } else {
    page = (
      <SearchPage
        PortalSite={portalSite}
        locale={locale}
        options={options}
        filters={filters}
      />
    );
  }

  return (
    <CurrencyProvider currencies={portalSite.currencies}>
      {page}
    </CurrencyProvider>
  );
}

export default App;
