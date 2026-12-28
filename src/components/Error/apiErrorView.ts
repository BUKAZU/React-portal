import { t } from '../../intl';
import { el } from '../../_lib/dom';
import { reportError } from '../../_lib/sentry';
import { whenChanged } from '../../_lib/when_changed';
import type { PlainView } from '../CalendarPage/formParts/keyedView';

/** An error carrying several messages to display, such as CreateBookingError. */
type ErrorWithMessages = Error & { messages: readonly string[] };

export type ApiErrorSource = ErrorWithMessages | Error;

export interface ApiErrorProps {
  error: ApiErrorSource;
}

const reportedErrors = new WeakSet<object>();

function hasMessages(source: ApiErrorSource): source is ErrorWithMessages {
  return (
    'messages' in source &&
    Array.isArray((source as ErrorWithMessages).messages) &&
    (source as ErrorWithMessages).messages.every((m) => typeof m === 'string')
  );
}

/** Collect the messages to render: the REST clients either carry a list of
 * messages (CreateBookingError) or a single one. */
function getErrorMessages(source: ApiErrorSource): readonly string[] {
  if (hasMessages(source)) {
    return source.messages;
  }
  return [source.message];
}

/** The messages to show. Reports the error too, once per error object. */
export function reportedMessages(source: ApiErrorSource): readonly string[] {
  const messages = getErrorMessages(source);
  if (!reportedErrors.has(source)) {
    reportedErrors.add(source);
    reportError(new Error(messages.join('\n')));
  }
  return messages;
}

/** For something that broke here: its message means nothing to the visitor. */
export function createCrashError(reason: unknown): HTMLElement {
  reportError(reason as Error);
  return el(
    'div',
    { class: 'bukazu-error-message' },
    el('h2', {}, t('something_went_wrong_please_try_again'))
  );
}

/** What went wrong, with the messages of the API. */
export function createApiError(source: ApiErrorSource): HTMLElement {
  return el(
    'div',
    { class: 'bukazu-error-message' },
    el('h2', {}, t('something_went_wrong_please_try_again')),
    el(
      'ul',
      {},
      ...reportedMessages(source).map((message) => el('li', {}, message))
    )
  );
}

/** Mounts `createApiError`; another error replaces the one on screen. */
export function mountApiError(
  container: HTMLElement,
  initial: ApiErrorProps
): PlainView<ApiErrorProps> {
  const whenErrorChanged = whenChanged();
  const update = ({ error }: ApiErrorProps): void =>
    whenErrorChanged([error], () =>
      container.replaceChildren(createApiError(error))
    );
  update(initial);

  return { update, destroy: () => container.replaceChildren() };
}
