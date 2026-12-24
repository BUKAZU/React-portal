import { t } from '../../../intl';
import { el } from '../../../_lib/dom';
import type { HouseType } from '../../../types';
import { readField, type FormState } from './formState';
import { mountKeyedView, type PlainView } from './keyedView';

export interface BookingOrOptionProps {
  house: Pick<HouseType, 'allow_option'>;
  form: FormState;
}

/** The choice between a booking and an option; empty when there is none. */
export function mountBookingOrOption(
  container: HTMLElement,
  props: BookingOrOptionProps
): PlainView<BookingOrOptionProps> {
  return mountKeyedView(
    container,
    props,
    ({ house }) => [!!house.allow_option],
    (latest) => {
      if (!latest().house.allow_option) {
        return { nodes: [], sync: () => undefined };
      }

      const radio = (value: string): HTMLInputElement => {
        const input = el('input', {
          name: 'is_option',
          id: value,
          type: 'radio',
          value,
          class: 'radio-button'
        });
        input.addEventListener('change', () =>
          latest().form.setFieldValue('is_option', value)
        );
        return input;
      };
      const row = (input: HTMLInputElement, label: string): HTMLElement =>
        el('div', {}, input, el('label', { for: input.id }, t(label)));

      const option = radio('true');
      const booking = radio('false');

      return {
        nodes: [
          el(
            'div',
            {},
            el(
              'div',
              { class: 'booking_option' },
              el('div', { class: 'legend' }),
              row(option, 'option'),
              row(booking, 'booking')
            )
          )
        ],
        sync({ form }) {
          const value = String(readField(form, 'is_option').value);
          option.checked = value === 'true';
          booking.checked = value === 'false';
        }
      };
    }
  );
}
