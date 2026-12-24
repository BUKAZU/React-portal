import { t } from '../../../intl';
import { el } from '../../../_lib/dom';
import type { BookingFormConfigurationType, HouseType } from '../../../types';
import { createNumberField } from './fieldsView';
import type { FormState } from './formState';
import { mountKeyedView, type PlainView } from './keyedView';

export interface GuestsProps {
  house: Pick<HouseType, 'persons'>;
  configuration: BookingFormConfigurationType;
  form: FormState;
}

/** How many adults, children and babies come, as far as they are allowed. */
export function mountGuests(
  container: HTMLElement,
  props: GuestsProps
): PlainView<GuestsProps> {
  return mountKeyedView(
    container,
    props,
    ({ house, configuration }) => [
      house.persons,
      configuration.adults_from_age,
      configuration.children_allowed,
      configuration.children_from_age,
      configuration.children_till_age,
      configuration.babies_allowed,
      configuration.babies_till_age
    ],
    (latest) => {
      const { house, configuration } = latest();
      const field = (name: string, count: number, description: string) =>
        createNumberField({ name, count, description }, () => latest().form);

      const fields = [
        field(
          'adults',
          house.persons,
          t('adults_from', { age: configuration.adults_from_age })
        )
      ];
      if (configuration.children_allowed) {
        fields.push(
          field(
            'children',
            house.persons - 1,
            t('children_from', {
              from: configuration.children_from_age,
              til: configuration.children_till_age
            })
          )
        );
      }
      if (configuration.babies_allowed) {
        fields.push(
          field(
            'babies',
            house.persons - 1,
            t('babies_from', { babies: configuration.babies_till_age })
          )
        );
      }

      return {
        nodes: [
          el('div', { class: 'bu-guests' }, ...fields.map(({ node }) => node))
        ],
        sync: ({ form }) => fields.forEach(({ sync }) => sync(form))
      };
    }
  );
}
