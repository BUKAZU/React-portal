import React, { useEffect, useRef } from 'react';
import { mountArticlesPage } from './articlesPage';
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

  useEffect(
    () =>
      mountArticlesPage(
        containerRef.current!,
        { portalCode, apiUrl, locale },
        currencies
      ),
    [portalCode, apiUrl, locale, currencies]
  );

  return <div className="bu-articles" ref={containerRef} />;
}

export default ArticlesPageMount;
