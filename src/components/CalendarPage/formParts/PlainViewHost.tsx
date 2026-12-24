import React, { useContext, useLayoutEffect, useRef } from 'react';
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
 * Layout effects, so an input is in line with the form state before the next
 * key press is handled.
 */
function PlainViewHost<P>({ mount, props }: Props<P>): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const view = useRef<PlainView<P> | null>(null);
  const { locale } = useContext(AppContext);

  useLayoutEffect(() => {
    const mounted = mount(ref.current as HTMLDivElement, props);
    view.current = mounted;
    return () => mounted.destroy();
    // props: later ones go through update(). locale: the texts are translated
    // when the view is built.
  }, [mount, locale]);

  useLayoutEffect(() => {
    (view.current as PlainView<P>).update(props);
  });

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default PlainViewHost;
