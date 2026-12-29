import { createElement, type ReactElement } from 'react';
import PlainViewHost from './components/PlainViewHost';
import { mountPortalInto, PORTAL_CLASS, type PortalProps } from './portal';

/**
 * The portal as a React component, for sites that install the npm package.
 * Everything it shows is plain TypeScript: see `portal.ts`.
 */
function Portal(props: PortalProps): ReactElement {
  return createElement(PlainViewHost<PortalProps>, {
    className: PORTAL_CLASS,
    mount: mountPortalInto,
    props
  });
}

export default Portal;
