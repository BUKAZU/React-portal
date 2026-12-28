import { hasFilterValue } from '../../../_lib/active_filters';
import { el } from '../../../_lib/dom';
import { keyedChildren, type KeyedChild } from '../../../_lib/keyed_children';
import type { PlainView } from '../../CalendarPage/formParts/keyedView';
import { commitControl } from './commitControl';
import type { FieldProps, FiltersType } from './filter_types';
import {
  isOutsideCountries,
  toFilterOptions,
  type FilterOption
} from './helper';

function isOutsideRegions(
  option: FilterOption,
  { regions }: FiltersType
): boolean {
  if (!hasFilterValue(regions)) return false;
  return !(Array.isArray(regions) ? regions : [regions]).includes(
    option.region
  );
}

/**
 * A `select` filter field, starting with an empty option. Cities and regions
 * outside the chosen country, and cities outside the chosen region, are hidden.
 */
export function mountSelectFilter(
  container: HTMLElement,
  initial: FieldProps
): PlainView<FieldProps> {
  let props = initial;
  const fieldId = initial.field.id;

  function isHidden(option: FilterOption): boolean {
    if (option.id === '') return false;
    const { filters } = props;
    if (fieldId === 'regions') return isOutsideCountries(option, filters);
    if (fieldId !== 'cities') return false;
    return (
      isOutsideCountries(option, filters) || isOutsideRegions(option, filters)
    );
  }

  function createOption(id: string): KeyedChild<FilterOption> {
    const node = el('option', { value: id });
    return {
      node,
      sync(option) {
        const hidden = isHidden(option);
        node.textContent = option.name;
        if (option.region) node.id = option.region;
        node.disabled = hidden;
        node.hidden = hidden;
      }
    };
  }

  const select = el('select', { id: fieldId, name: fieldId });
  const showOptions = keyedChildren(select, createOption);
  const control = commitControl(select, ['change', 'blur'], (value) =>
    props.onChange(fieldId, value)
  );

  function sync(): void {
    const options = toFilterOptions(['', ...props.field.options]);
    showOptions(options.map(({ id }) => id)).forEach((option, index) =>
      option.sync(options[index])
    );
    control.show(props.value);
  }

  sync();
  container.replaceChildren(select);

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
