import React, { useEffect, useRef } from 'react';
import type { MountView, PlainView } from './CalendarPage/formParts/keyedView';

interface Props<P> {
  /** Must keep its identity between renders; a new one mounts the view anew. */
  mount: MountView<P>;
  props: P;
}

/**
 * React host for a plain-TS page. It goes away when the app itself is plain.
 * A change of language is up to the view, which gets it with the props.
 *
 * No layout effects: React also cleans those up when it only hides the portal,
 * which would throw away what the guest entered.
 */
function PlainViewHost<P>({ mount, props }: Props<P>): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const view = useRef<PlainView<P> | null>(null);

  useEffect(() => {
    const mounted = mount(ref.current as HTMLDivElement, props);
    view.current = mounted;
    return () => mounted.destroy();
    // props: later ones go through update().
  }, [mount]);

  useEffect(() => {
    (view.current as PlainView<P>).update(props);
  });

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default PlainViewHost;
