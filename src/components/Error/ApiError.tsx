import React from 'react';
import { t } from '../../intl';
import { reportedMessages, type ApiErrorSource } from './apiErrorView';

type ApiErrorProps = {
  errors: ApiErrorSource;
};

/** React version of `createApiError`, for the parts that are still React. */
function ApiError({ errors }: ApiErrorProps): JSX.Element {
  return (
    <div className="bukazu-error-message">
      <h2>{t('something_went_wrong_please_try_again')}</h2>
      <ul>
        {reportedMessages(errors).map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </div>
  );
}

export default ApiError;
