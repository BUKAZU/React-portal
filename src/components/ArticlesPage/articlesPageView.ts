import { mountArticlesPage } from './articlesPage';
import { el } from '../../_lib/dom';
import { whenChanged } from '../../_lib/when_changed';
import type { ApiConfig } from '../../_lib/articles';
import type { SettingsCurrencies } from '../../_lib/currencies';
import type { PlainView } from '../CalendarPage/formParts/keyedView';

export interface ArticlesPageProps extends ApiConfig {
  currencies?: SettingsCurrencies;
}

/** Shows the articles page, and starts it over when one of the props changes. */
export function mountArticlesView(
  container: HTMLElement,
  initial: ArticlesPageProps
): PlainView<ArticlesPageProps> {
  const node = el('div', { class: 'bu-articles' });
  container.replaceChildren(node);

  let close = (): void => undefined;
  const whenPropsChanged = whenChanged();

  const update = (props: ArticlesPageProps): void => {
    const { currencies, portalCode, apiUrl, locale } = props;
    // Currencies by value: every load of the settings makes a new object, and
    // starting over empties the visitor's cart.
    const currenciesKey = JSON.stringify(currencies);
    whenPropsChanged([portalCode, apiUrl, locale, currenciesKey], () => {
      close();
      close = mountArticlesPage(
        node,
        { portalCode, apiUrl, locale },
        currencies
      );
    });
  };
  update(initial);

  return {
    update,
    destroy() {
      close();
      container.replaceChildren();
    }
  };
}
