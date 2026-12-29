import { createElement, type ReactElement } from 'react';
import PlainViewHost from './components/PlainViewHost';
import { mountPortal, type PortalProps } from './portal';

/**
 * The portal as a React component, for sites that install the npm package.
 * Everything it shows is plain TypeScript: see `portal.ts`.
 */
function Portal(props: PortalProps): ReactElement {
  return createElement(PlainViewHost<PortalProps>, {
    mount: mountPortal,
    props
  });
}

export default Portal;
