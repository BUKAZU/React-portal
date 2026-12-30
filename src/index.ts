import { createElement, type ReactElement } from 'react';
import PlainViewHost from './components/PlainViewHost';
import { registerMap3d } from './_lib/map3d_loader';
import { mountPortalInto, PORTAL_CLASS, type PortalProps } from './portal';

registerMap3d(() => import('./components/MapPage/map3d'));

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
