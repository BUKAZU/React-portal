import React from 'react';
import { t } from '../../../intl';
import Modal from '../../Modal';
import Icon from '../../icons/info.svg';
import { DateField } from '../FormItems';
import { useBookingField, useBookingFormContext } from '../BookingFormContext';
import CancelInsuranceText from './CancelInsuranceText';
import { canTakeGroupInsurance } from './BookingHelpers';
import { PossibleValues } from './form_types';
import { HouseType } from '../../../types';

type Props = {
  house: HouseType;
  values: PossibleValues;
};

/**
 * None / Standard / Group as chips; the value travels as cancel_insurance
 * (0, 1 or 2, matching the backend's Insured constants).
 */
function CancelInsurance({ values }: Pick<Props, 'values'>) {
  const field = useBookingField('cancel_insurance');
  const { errors, setFieldValue } = useBookingFormContext();

  const value = String(field.value);
  const option = (optionValue: string, label: string, disabled = false) => (
    <button
      type="button"
      className="bu-chip"
      aria-pressed={value === optionValue}
      disabled={disabled}
      onClick={() => setFieldValue('cancel_insurance', optionValue)}
    >
      {t(label)}
    </button>
  );

  return (
    <div className="form-row bu-insurance">
      <div className="bu-field-label" id="cancel_insurance_label">
        {t('cancel_insurance')}
        <Modal buttonText={<Icon />}>
          <CancelInsuranceText />
        </Modal>
      </div>
      <div
        className="bu-chips"
        role="group"
        aria-labelledby="cancel_insurance_label"
      >
        {option('0', 'none')}
        {option('1', 'cancel_insurance_normal')}
        {option('2', 'cancel_insurance_group', !canTakeGroupInsurance(values))}
      </div>
      <span
        className={
          errors.cancel_insurance
            ? 'error-message bu-error-message'
            : 'bu-input-description'
        }
      >
        {t('cancel_insurance_group_hint')}
      </span>
      <input type="hidden" name="cancel_insurance" value={value} />
    </div>
  );
}

export const Insurances = ({ house, values }: Props) => {
  if (house.cancel_insurance) {
    return (
      <div className="form-section bup-16" id="insurances">
        <h2>{t('insurances')}</h2>
        <CancelInsurance values={values} />
        {values.cancel_insurance && values.cancel_insurance !== '0' && (
          <DateField
            label="extra_fields.date_of_birth"
            name="extra_fields.date_of_birth"
            required
            inline={false}
            description={t('insurance_company_needs_date_of_birth')}
          />
        )}
      </div>
    );
  }

  return <div />;
};
