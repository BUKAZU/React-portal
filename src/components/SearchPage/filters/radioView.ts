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
 * A `radio` filter field. Options that belong to another country than the
 * chosen one are hidden.
 */
export function mountRadioFilter(
  container: HTMLElement,
  initial: FieldProps
): PlainView<FieldProps> {
  let props = initial;
  const fieldId = initial.field.id;

  function createItem(id: string): KeyedChild<FilterOption> {
    // With the field: other radio fields may offer the same option ids.
    const inputId = `${fieldId}-${id}`;
    const input = el('input', {
      type: 'radio',
      name: fieldId,
      id: inputId,
      value: id
    });
    const label = el('label', { for: inputId });
    const node = el('li', { class: 'bu-list-item' }, input, label);
    // Not on blur: passing over a radio without picking it is no choice.
    input.addEventListener('change', () => props.onChange(fieldId, id));
    return {
      node,
      sync(option) {
        const hidden =
          !!option.country_id && isOutsideCountries(option, props.filters);
        setText(label, option.name);
        node.classList.toggle('bu-disabled', hidden);
        input.disabled = hidden;
      }
    };
  }

  const list = el('ul', { class: 'radioList', role: 'radiogroup' });
  const showItems = keyedChildren(list, createItem);

  function sync(): void {
    const options = toFilterOptions(props.field.options);
    nameGroup(list, props);
    showItems(options.map(({ id }) => id)).forEach((item, index) =>
      item.sync(options[index])
    );
  }

  sync();
  container.replaceChildren(list);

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
