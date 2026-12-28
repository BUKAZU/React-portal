import { el, setText } from '../../../_lib/dom';
import { keyedChildren, type KeyedChild } from '../../../_lib/keyed_children';
import type { PlainView } from '../../CalendarPage/formParts/keyedView';
import type { FieldProps } from './filter_types';
import {
  isOutsideCountries,
  nameGroup,
  toFilterOptions,
  type FilterOption
} from './helper';

/**
 * A `list` filter field shown as single-select chips: clicking a chip picks
 * it, clicking the picked chip again clears the filter. City and region chips
 * that do not belong to the chosen country are hidden.
 */
export function mountListFilter(
  container: HTMLElement,
  initial: FieldProps
): PlainView<FieldProps> {
  let props = initial;
  const fieldId = initial.field.id;
  const dependsOnCountry = ['cities', 'regions'].includes(fieldId);

  function createChip(id: string): KeyedChild<FilterOption> {
    const node = el('button', {
      type: 'button',
      class: 'bu-chip',
      'data-value': id
    });
    node.addEventListener('click', () =>
      props.onChange(fieldId, props.value === id ? null : id)
    );
    return {
      node,
      sync(option) {
        const hidden =
          dependsOnCountry && isOutsideCountries(option, props.filters);
        setText(node, option.name);
        node.classList.toggle('bu-disabled', hidden);
        node.disabled = hidden;
        node.setAttribute('aria-pressed', String(props.value === id));
      }
    };
  }

  const group = el('div', { class: 'bu-chips', role: 'group' });
  const showChips = keyedChildren(group, createChip);

  function sync(): void {
    const options = toFilterOptions(props.field.options);
    nameGroup(group, props);
    showChips(options.map(({ id }) => id)).forEach((chip, index) =>
      chip.sync(options[index])
    );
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
