import { el } from '../../_lib/dom';
import { normalizeLocale } from '../../_lib/locale';
import type { FiltersType } from '../SearchPage/filters/filter_types';
import {
  mountKeyedView,
  type PlainView
} from '../CalendarPage/formParts/keyedView';

export interface IntegrationSettings {
  portalCode: string;
  objectCode?: string;
  pageType?: string;
  locale?: string;
  filters?: FiltersType;
}

export interface IntegrationErrorProps {
  messages: readonly string[];
}

const isObject = (value: unknown): boolean =>
  Object.prototype.toString.call(value) === '[object Object]';

/**
 * What the embedding page got wrong and keeps the portal from working. Logs
 * that, and what it can work with, for the developer of that page.
 */
export function findIntegrationErrors({
  portalCode,
  objectCode,
  pageType,
  locale,
  filters
}: IntegrationSettings): string[] {
  const errors: string[] = [];

  if (!portalCode) {
    errors.push('No portal code is specified, so portal is not working');
  }
  if (pageType && !['reviews', 'articles', 'map'].includes(pageType)) {
    errors.push(`'${pageType}' is not a valid page`);
  }
  if (pageType === 'map' && !objectCode) {
    errors.push('The map page needs an object code');
  }
  errors.forEach((message) => console.error(message));

  if (!locale) {
    console.warn('No locale is set; defaulting to English.');
  } else {
    const originalLanguage = locale.toLowerCase().split(/[-_]/)[0];
    if (normalizeLocale(locale) === 'en' && originalLanguage !== 'en') {
      console.warn(
        `Locale '${locale}' is not supported, defaulting to English`
      );
    }
  }

  if (filters && !isObject(filters)) {
    console.error('Filters variable is not an object', filters);
  }

  return errors;
}

/** Shows the messages of `findIntegrationErrors`. */
export function mountIntegrationError(
  container: HTMLElement,
  initial: IntegrationErrorProps
): PlainView<IntegrationErrorProps> {
  return mountKeyedView(
    container,
    initial,
    ({ messages }) => [...messages],
    (latest) => ({
      nodes: [
        el(
          'div',
          {},
          el('h2', {}, 'Something went wrong please try again'),
          el(
            'ul',
            {},
            ...latest().messages.map((message) => el('li', {}, message))
          )
        )
      ],
      sync: () => undefined
    })
  );
}
