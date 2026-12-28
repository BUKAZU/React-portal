import type { MountView, PlainView } from '../CalendarPage/formParts/keyedView';
import { createCrashError } from './apiErrorView';

/**
 * Gives a view that shows an error when the given one throws while it is
 * mounted or updated, so a crash does not take down the page around it.
 *
 * `resetKey` says what the view shows, such as the object code. A new value
 * gives a view that crashed another try; one that works is not mounted again.
 */
export function withErrorBoundary<P>(
  mount: MountView<P>,
  resetKey: (props: P) => string
): MountView<P> {
  return (container, initial) => {
    let view: PlainView<P> | null = null;
    let crashedKey = '';

    const crash = (error: unknown, props: P): void => {
      console.error(error);
      crashedKey = resetKey(props);
      destroy();
      container.replaceChildren(createCrashError(error));
    };

    const start = (props: P): void => {
      container.replaceChildren();
      try {
        view = mount(container, props);
      } catch (error) {
        crash(error, props);
      }
    };

    const destroy = (): void => {
      const old = view;
      view = null;
      try {
        old?.destroy();
      } catch (error) {
        // Nothing to show: the view goes away, broken or not.
        console.error(error);
      }
      container.replaceChildren();
    };

    start(initial);

    return {
      update(props) {
        if (!view) {
          if (resetKey(props) !== crashedKey) start(props);
          return;
        }
        try {
          view.update(props);
        } catch (error) {
          crash(error, props);
        }
      },
      destroy
    };
  };
}
