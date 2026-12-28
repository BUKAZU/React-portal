import React, { useEffect, useMemo, useRef } from 'react';
import { mountArticlesPage } from './articlesPage';
import type { CartLine } from '../../_lib/article_cart';
import type { SettingsCurrencies } from '../../_lib/currencies';

interface Props {
  portalCode: string;
  apiUrl: string;
  locale: string;
  currencies?: SettingsCurrencies;
}

/** Thin React wrapper around the plain TypeScript articles page. */
function ArticlesPageMount({
  portalCode,
  apiUrl,
  locale,
  currencies
}: Props): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  // Of one portal; another language keeps what was added.
  const cart = useMemo<CartLine[]>(() => [], [portalCode, apiUrl]);

  useEffect(
    () =>
      mountArticlesPage(
        containerRef.current!,
        { portalCode, apiUrl, locale },
        currencies,
        cart
      ),
    [portalCode, apiUrl, locale, currencies, cart]
  );

  return <div className="bu-articles" ref={containerRef} />;
}

export default ArticlesPageMount;
