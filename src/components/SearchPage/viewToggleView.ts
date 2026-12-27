import { t } from '../../intl';
import { el } from '../../_lib/dom';
import type { ViewMode } from '../../_lib/view_mode';
import type { PlainView } from '../CalendarPage/formParts/keyedView';
import { gridIcon, viewListIcon } from '../icons/plain';

export interface ViewToggleProps {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
}

/** Segmented grid / list switch for the results layout. */
export function mountViewToggle(
  container: HTMLElement,
  initial: ViewToggleProps
): PlainView<ViewToggleProps> {
  let props = initial;

  function createButton(mode: ViewMode, icon: SVGSVGElement) {
    const button = el('button', { type: 'button' });
    button.append(icon);
    button.addEventListener('click', () => props.onChange(mode));
    return {
      button,
      sync() {
        button.setAttribute('aria-pressed', String(props.mode === mode));
        button.setAttribute('aria-label', t(`${mode}_view`));
      }
    };
  }

  const buttons = [
    createButton('grid', gridIcon()),
    createButton('list', viewListIcon())
  ];
  const group = el(
    'div',
    { class: 'bu-view-toggle', role: 'group' },
    ...buttons.map(({ button }) => button)
  );

  function sync(): void {
    group.setAttribute('aria-label', t('view_mode'));
    buttons.forEach((button) => button.sync());
  }

  sync();
  container.replaceChildren(group);

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      container.replaceChildren();
    }
  };
}
