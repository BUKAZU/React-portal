import React from 'react';
import { mountArticlesPage } from './articlesPage';
import { withErrorBoundary } from '../Error/errorBoundary';
import PlainViewHost from '../PlainViewHost';
import type { SettingsCurrencies } from '../../_lib/currencies';

interface Props {
  portalCode: string;
  apiUrl: string;
  locale: string;
  currencies?: SettingsCurrencies;
}

const propsKey = (props: Props): string => JSON.stringify(props);

const articlesPage = withErrorBoundary<Props>(
  (container, { currencies, ...config }) => ({
    // The key below mounts the page anew for other props.
    update: () => undefined,
    destroy: mountArticlesPage(container, config, currencies)
  }),
  propsKey
);

/** Thin React wrapper around the plain TypeScript articles page. */
function ArticlesPageMount(props: Props): React.JSX.Element {
  return (
    <div className="bu-articles">
      <PlainViewHost key={propsKey(props)} mount={articlesPage} props={props} />
    </div>
  );
}

export default ArticlesPageMount;
