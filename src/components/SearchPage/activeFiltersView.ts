import { t } from '../../intl';
import type { ActiveFilter } from '../../_lib/active_filters';
import { el } from '../../_lib/dom';
import { keyedChildren, type KeyedChild } from '../../_lib/keyed_children';
import type { PlainView } from '../CalendarPage/formParts/keyedView';
import { closeIcon } from '../icons/plain';

export interface ActiveFiltersProps {
  items: ActiveFilter[];
  onRemove: (key: string) => void;
  onClear: () => void;
}

/**
 * The filters the visitor has set, as removable pills at the top of the filter
 * panel. Shows nothing when no filter is active.
 */
export function mountActiveFilters(
  container: HTMLElement,
  initial: ActiveFiltersProps
): PlainView<ActiveFiltersProps> {
  let props = initial;

  function createPill(key: string): KeyedChild<ActiveFilter> {
    const text = el('span');
    const node = el(
      'button',
      { type: 'button', class: 'bu-pill', 'data-filter-key': key },
      text,
      el('span', { class: 'bu-pill-remove' }, closeIcon())
    );
    node.addEventListener('click', () => props.onRemove(key));
    return {
      node,
      sync(item) {
        text.textContent = item.text;
        node.setAttribute(
          'aria-label',
          t('remove_filter', { filter: item.text })
        );
      }
    };
  }

  const count = el('span');
  const clear = el('button', { type: 'button', class: 'bu-link-button' });
  clear.addEventListener('click', () => props.onClear());
  const pills = el('div', { class: 'bu-pills' });
  const showPills = keyedChildren(pills, createPill);
  const root = el(
    'div',
    { class: 'bu-active-filters' },
    el('div', { class: 'bu-active-filters-header' }, count, clear),
    pills
  );

  function sync(): void {
    const { items } = props;

    showPills(items.map(({ key }) => key)).forEach((pill, index) =>
      pill.sync(items[index])
    );
    if (items.length === 0) {
      root.remove();
      return;
    }
    count.textContent = t('active_filters', { count: items.length });
    clear.textContent = t('clear_all');
    // Only when it is not there yet: adding it again would take the focus away.
    if (!root.parentNode) container.append(root);
  }

  container.replaceChildren();
  sync();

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
