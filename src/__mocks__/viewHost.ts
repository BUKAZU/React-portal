import type {
  MountView,
  PlainView
} from '../components/CalendarPage/formParts/keyedView';
import { setByString } from '../components/CalendarPage/formParts/BookingHelpers';
import type { FormState } from '../components/CalendarPage/formParts/formState';

export interface ViewHost<P> {
  /** Mounts the view, or gives the one that is there other props. */
  render: (props: P) => void;
  unmount: () => void;
}

/** Does with a view what the page around it does. */
export function createViewHost<P>(
  container: HTMLElement,
  mount: MountView<P>
): ViewHost<P> {
  let view: PlainView<P> | null = null;

  return {
    render(props) {
      if (view) view.update(props);
      else view = mount(container, props);
    },
    unmount() {
      view?.destroy();
      view = null;
    }
  };
}

/** Renders with a form that keeps what is entered, and shows it again. */
export function renderWithForm<P>(
  host: ViewHost<P>,
  initial: Pick<FormState, 'values'> & Partial<FormState>,
  toProps: (form: FormState) => P
): void {
  let { values } = initial;
  const draw = (): void =>
    host.render(
      toProps({
        errors: {},
        touched: {},
        ...initial,
        values,
        setFieldValue(name, value) {
          values = setByString(
            values as unknown as Record<string, unknown>,
            name,
            value
          ) as unknown as FormState['values'];
          draw();
        }
      })
    );
  draw();
}

// Taken before a test can install fake timers.
const realSetTimeout = setTimeout;

/** Waits until everything that was ready to run has run. */
export const settled = (): Promise<void> =>
  new Promise((resolve) => realSetTimeout(resolve, 0));
