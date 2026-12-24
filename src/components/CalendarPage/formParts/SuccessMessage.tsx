import React, { useContext } from 'react';
import { t } from '../../../intl';
import Check from '../../icons/Check.svg';
import { PitchContext } from '../PitchContext';

const SuccessMessage = () => {
  const pitch = useContext(PitchContext);
  return (
    <div className="success-message bu-success">
      <div className="bu-success-icon">
        <Check size={28} />
      </div>
      <h3>{t('thank_you_for_your_request')}</h3>
      <p>{t('we_sent_confirmation_check_email')}</p>
      <p className="bu-success-hint">
        {t(pitch ? 'returning_to_map' : 'returning_to_calendar')}
      </p>
    </div>
  );
};

export default SuccessMessage;
