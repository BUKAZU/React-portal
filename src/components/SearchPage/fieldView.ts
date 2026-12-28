import type { MountView, PlainView } from '../CalendarPage/formParts/keyedView';
import type { FieldProps } from './filters/filter_types';
import { resolveFieldType } from './filters/helper';
import {
  mountDateFilter,
  mountNumberFilter,
  mountTextFilter
} from './filters/inputViews';
import { mountListFilter } from './filters/listView';
import { mountRadioFilter } from './filters/radioView';
import { mountSelectFilter } from './filters/selectView';

const VIEWS: Record<string, MountView<FieldProps>> = {
  select: mountSelectFilter,
  list: mountListFilter,
  radio: mountRadioFilter,
  number: mountNumberFilter,
  date: mountDateFilter,
  text: mountTextFilter
};

/** The control of one filter field, in the form its type asks for. */
export function mountField(
  container: HTMLElement,
  initial: FieldProps
): PlainView<FieldProps> {
  let type = resolveFieldType(initial.field);
  let view = VIEWS[type](container, initial);

  return {
    update(next) {
      const nextType = resolveFieldType(next.field);
      if (nextType === type) {
        view.update(next);
        return;
      }
      type = nextType;
      view.destroy();
      view = VIEWS[type](container, next);
    },
    destroy() {
      view.destroy();
    }
  };
}
