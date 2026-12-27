import React, { useContext, useEffect, useRef } from 'react';
import { AppContext } from '../../AppContext';
import type { MountView, PlainView } from './keyedView';

interface Props<P> {
  /** Must keep its identity between renders; a new one mounts the view anew. */
  mount: MountView<P>;
  props: P;
}

/**
 * React host for the plain-TS form parts. It goes away with the React form.
 *
 * No layout effects: React also cleans those up when it only hides the portal,
 * which would throw away what the guest entered.
 */
function PlainViewHost<P>({ mount, props }: Props<P>): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const view = useRef<PlainView<P> | null>(null);
  const { locale } = useContext(AppContext);

  useEffect(() => {
    const mounted = mount(ref.current as HTMLDivElement, props);
    view.current = mounted;
    return () => mounted.destroy();
    // props: later ones go through update(). locale: the texts are translated
    // when the view is built.
  }, [mount, locale]);

  useEffect(() => {
    (view.current as PlainView<P>).update(props);
  });

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default PlainViewHost;
