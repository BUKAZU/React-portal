import './styles/main.css';
import { mountApp, type AppProps } from './components/appView';
import type { PlainView } from './components/CalendarPage/formParts/keyedView';
import {
  findIntegrationErrors,
  mountIntegrationError,
  type IntegrationErrorProps
} from './components/Error/integrationErrorView';
import type { FiltersType } from './components/SearchPage/filters/filter_types';
import { el } from './_lib/dom';
import { normalizeLocale } from './_lib/locale';
import { initSentry, reportMessage, setSentryContext } from './_lib/sentry';
import { whenChanged } from './_lib/when_changed';

export interface PortalProps {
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

/** The class of the portal's own element, which the stylesheet relies on. */
export const PORTAL_CLASS = 'bu-portal';

/** Shows the portal in a new element inside the given one. */
export function mountPortal(
  host: HTMLElement,
  props: PortalProps
): PlainView<PortalProps> {
  const container = el('div', { class: PORTAL_CLASS });
  host.replaceChildren(container);
  const portal = mountPortalInto(container, props);

  return {
    update: portal.update,
    destroy() {
      portal.destroy();
      host.replaceChildren();
    }
  };
}

/**
 * The portal as an embedding page asks for it: shows what that page got wrong,
 * or else the app. The container needs the `PORTAL_CLASS`.
 */
export function mountPortalInto(
  container: HTMLElement,
  initial: PortalProps
): PlainView<PortalProps> {
  let app: PlainView<AppProps> | null = null;
  let errorView: PlainView<IntegrationErrorProps> | null = null;
  let errors: string[] = [];

  const whenSentryChanged = whenChanged();
  const whenSettingsChanged = whenChanged();
  const whenErrorsChanged = whenChanged();

  function showErrors(): void {
    app?.destroy();
    app = null;
    if (errorView) errorView.update({ messages: errors });
    else errorView = mountIntegrationError(container, { messages: errors });
  }

  function showApp(props: AppProps): void {
    errorView?.destroy();
    errorView = null;
    if (app) app.update(props);
    else app = mountApp(container, props);
  }

  function update({
    portalCode,
    objectCode,
    pageType,
    locale: givenLocale,
    filters,
    api_url = 'https://api.bukazu.com',
    sentryDsn
  }: PortalProps): void {
    const locale = normalizeLocale(givenLocale);

    // Before anything that can report an error: a report needs the context.
    whenSentryChanged([sentryDsn, portalCode, objectCode, locale], () => {
      if (sentryDsn) initSentry(sentryDsn);
      setSentryContext({ portalCode, objectCode, locale });
    });

    // Only for other settings, because finding the errors also logs them.
    whenSettingsChanged(
      [portalCode, objectCode, pageType, givenLocale, filters],
      () => {
        errors = findIntegrationErrors({
          portalCode,
          objectCode,
          pageType,
          // As it was given: the resolved one is always supported.
          locale: givenLocale,
          filters
        });
      }
    );
    whenErrorsChanged([JSON.stringify(errors)], () =>
      errors.forEach((message) => reportMessage(message))
    );

    if (errors.length > 0) {
      showErrors();
      return;
    }
    showApp({
      pageType,
      filters,
      config: { portalCode, objectCode, locale, apiUrl: api_url }
    });
  }
  update(initial);

  return {
    update,
    destroy() {
      app?.destroy();
      container.replaceChildren();
    }
  };
}
