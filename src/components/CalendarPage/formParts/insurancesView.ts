import { t } from '../../../intl';
import { el } from '../../../_lib/dom';
import { infoIcon } from '../../icons/plain';
import { createModal } from '../../Modal/modal';
import type { HouseType, LocaleType } from '../../../types';
import { canTakeGroupInsurance } from './BookingHelpers';
import { createDateField } from './fieldsView';
import { readField, type FormState } from './formState';
import { mountKeyedView, type PlainView } from './keyedView';
import { createCancelInsuranceText } from './messagesView';

export interface InsurancesProps {
  house: Pick<HouseType, 'cancel_insurance'>;
  locale: LocaleType;
  form: FormState;
}

/**
 * The cancellation insurance: None / Standard / Group as chips. The value
 * travels as cancel_insurance (0, 1 or 2, matching the backend's Insured
 * constants). With an insurance the date of birth is asked for as well.
 */
export function mountInsurances(
  container: HTMLElement,
  props: InsurancesProps
): PlainView<InsurancesProps> {
  return mountKeyedView(
    container,
    props,
    ({ house, locale }) => [!!house.cancel_insurance, locale],
    (latest) => {
      if (!latest().house.cancel_insurance) {
        return { nodes: [], sync: () => undefined };
      }

      const chip = (value: string, label: string): HTMLButtonElement => {
        const button = el(
          'button',
          { type: 'button', class: 'bu-chip', value },
          t(label)
        );
        button.addEventListener('click', () =>
          latest().form.setFieldValue('cancel_insurance', value)
        );
        return button;
      };
      const group = chip('2', 'cancel_insurance_group');
      const chips = [
        chip('0', 'none'),
        chip('1', 'cancel_insurance_normal'),
        group
      ];
      const hint = el('span', {}, t('cancel_insurance_group_hint'));
      const hidden = el('input', { type: 'hidden', name: 'cancel_insurance' });
      const dateOfBirth = createDateField(
        {
          name: 'extra_fields.date_of_birth',
          required: true,
          description: t('insurance_company_needs_date_of_birth')
        },
        () => latest().form
      );

      const section = el(
        'div',
        { class: 'form-section bup-16', id: 'insurances' },
        el('h2', {}, t('insurances')),
        el(
          'div',
          { class: 'form-row bu-insurance' },
          el(
            'div',
            { class: 'bu-field-label', id: 'cancel_insurance_label' },
            t('cancel_insurance'),
            createModal({
              trigger: infoIcon(),
              content: createCancelInsuranceText(latest().locale)
            })
          ),
          el(
            'div',
            {
              class: 'bu-chips',
              role: 'group',
              'aria-labelledby': 'cancel_insurance_label'
            },
            ...chips
          ),
          hint,
          hidden
        )
      );

      return {
        nodes: [section],
        sync({ form }) {
          const value = String(readField(form, 'cancel_insurance').value);
          chips.forEach((button) =>
            button.setAttribute('aria-pressed', String(button.value === value))
          );
          group.disabled = !canTakeGroupInsurance(form.values);
          hint.className = form.errors.cancel_insurance
            ? 'error-message bu-error-message'
            : 'bu-input-description';
          hidden.value = value;

          dateOfBirth.sync(form);
          const insured = value !== '' && value !== '0';
          if (!insured) dateOfBirth.node.remove();
          else if (!dateOfBirth.node.parentNode) {
            section.append(dateOfBirth.node);
          }
        }
      };
    }
  );
}
