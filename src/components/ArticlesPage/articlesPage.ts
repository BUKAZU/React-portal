/** Framework-free controller that switches between search, order and status. */
import {
  addDays,
  readOrderToken,
  withOrderToken
} from '../../_lib/article_times';
import type { ApiConfig, Article } from '../../_lib/articles';
import {
  readStoredCurrency,
  storeCurrency,
  type SettingsCurrencies
} from '../../_lib/currencies';
import { createOrderView } from './orderView';
import type { CartLine } from '../../_lib/article_cart';
import { createSearchView } from './searchView';
import { createStatusView } from './statusView';
import type { Choice } from './shared';

export function mountArticlesPage(
  container: HTMLElement,
  config: ApiConfig,
  currencies?: SettingsCurrencies,
  /** Passed in by a caller that keeps it while the page is built anew. */
  cart: CartLine[] = []
): () => void {
  let view = 0;
  const allowed =
    currencies?.multi_currency && currencies.allowed.length > 1
      ? currencies.allowed
      : [];
  const stored = readStoredCurrency();
  const initialCurrency = allowed.length
    ? stored && allowed.includes(stored)
      ? stored
      : currencies!.default
    : undefined;
  let choice: Choice = {
    date: addDays(new Date(), 1),
    time: '10:00',
    minutes: 120,
    quantity: 1,
    currency: initialCurrency
  };

  function show(create: (isActive: () => boolean) => HTMLElement): void {
    const mine = ++view;
    container.replaceChildren(create(() => mine === view));
  }

  function search(): void {
    show((isActive) =>
      createSearchView({
        config,
        isActive,
        choice,
        // One order has one currency, so it is fixed once something is added.
        currencies: cart.length ? [] : allowed,
        cart,
        onCheckout: () => order(),
        onChoice: (next) => {
          if (next.currency) storeCurrency(next.currency);
          choice = next;
        },
        onOrder: order
      })
    );
  }

  function order(article?: Article): void {
    show((isActive) =>
      createOrderView({
        config,
        isActive,
        article,
        choice,
        cart,
        onAdd: (line) => {
          cart.push(line);
          search();
        },
        onRemove: (id) => {
          cart.splice(
            cart.findIndex((line) => line.id === id),
            1
          );
        },
        onBack: search,
        onPlaced: (token) => {
          cart.length = 0;
          window.history.replaceState(
            null,
            '',
            withOrderToken(window.location.href, token)
          );
          status(token);
        }
      })
    );
  }

  function status(token: string): void {
    show((isActive) =>
      createStatusView({
        config,
        isActive,
        token,
        onDone: () => {
          window.history.replaceState(
            null,
            '',
            withOrderToken(window.location.href, null)
          );
          search();
        }
      })
    );
  }

  const token = readOrderToken(window.location.href);
  if (token) status(token);
  else search();

  return () => {
    view += 1;
    container.replaceChildren();
  };
}
