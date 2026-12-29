import React, { useEffect } from 'react';
import { mountApp } from './components/appView';
// import registerServiceWorker from './registerServiceWorker';

import './styles/main.css';
import PlainViewHost from './components/PlainViewHost';
import {
  findIntegrationErrors,
  mountIntegrationError
} from './components/Error/integrationErrorView';
import { LocaleType } from './types';
import { FiltersType } from './components/SearchPage/filters/filter_types';
import { loadLocale } from './_lib/date_helper';
import { normalizeLocale } from './_lib/locale';
import { initSentry, reportMessage, setSentryContext } from './_lib/sentry';

interface Props {
  portalCode: string;
  objectCode: string;
  pageType?: string;
  locale?: string;
  filters?: FiltersType;
  /**
   * Origin of the Bukazu API. Only the origin is used, so the GraphQL URL
   * that older embedders pass ("https://api.bukazu.com/graphql") still works.
   */
  api_url?: string;
  sentryDsn?: string;
}

function Portal({
  portalCode,
  objectCode,
  pageType,
  locale,
  filters,
  api_url = 'https://api.bukazu.com',
  sentryDsn
}: Props): React.JSX.Element {
  const resolvedLocale: LocaleType = normalizeLocale(locale);

  // Comes before the effect that reports the integration errors: effects run in
  // this order, and a report needs the Sentry context.
  useEffect(() => {
    if (sentryDsn) {
      initSentry(sentryDsn);
    }
    setSentryContext({ portalCode, objectCode, locale: resolvedLocale });
  }, [sentryDsn, portalCode, objectCode, resolvedLocale]);

  useEffect(() => {
    void loadLocale(resolvedLocale);
  }, [resolvedLocale]);

  const errors = findIntegrationErrors({
    portalCode,
    objectCode,
    pageType,
    // As it was given: the resolved one is always supported.
    locale,
    filters
  });

  // Reported here and not by the view, whose effects run before those above.
  // The key is a string, so the same messages are not reported on each render.
  const errorsKey = JSON.stringify(errors);
  useEffect(() => {
    errors.forEach((message) => reportMessage(message));
  }, [errorsKey]);

  if (errors.length > 0) {
    return (
      <PlainViewHost
        mount={mountIntegrationError}
        props={{ messages: errors }}
      />
    );
  }

  return (
    <div className="bu-portal">
      <PlainViewHost
        mount={mountApp}
        props={{
          pageType,
          filters,
          config: {
            portalCode,
            objectCode,
            locale: resolvedLocale,
            apiUrl: api_url
          }
        }}
      />
    </div>
  );
}

export default Portal;
