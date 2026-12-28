import { formatNumber, t } from '../../../intl';
import {
  DiscountCodeError,
  fetchDiscountCode,
  type DiscountCodeResponse
} from '../../../_lib/discount_code';
import { el } from '../../../_lib/dom';
import type { LocaleType } from '../../../types';
import { bindControl, type FieldView } from './fieldsView';
import type { FormState } from './formState';

/** What a lookup needs besides the code itself. */
export interface DiscountCodeRequest {
  apiUrl: string;
  locale: LocaleType;
  portalCode: string;
  objectCode: string;
  currency?: string;
}

function resultContent(result: DiscountCodeResponse): HTMLElement[] {
  const content = [el('div', {}, result.name)];
  if (result.use_price) {
    if (result.price != null) {
      const price = formatNumber(result.price, {
        style: 'currency',
        currency: result.currency
      });
      content.push(el('div', {}, price));
    }
  } else if (result.percentage != null) {
    content.push(el('div', {}, `${result.percentage}%`));
  }
  return content;
}

/** The discount code input; leaving it looks the code up. */
export function createDiscountCodeField(
  form: () => FormState,
  request: () => DiscountCodeRequest
): FieldView {
  const input = el('input', { id: 'discount_code', name: 'discount_code' });
  const node = el(
    'div',
    { class: 'form-row inline' },
    el('label', { for: 'discount_code' }, t('discount_code')),
    input
  );
  const message = el('div', { class: 'bu_discount_code' });
  const show = (...content: (Node | string)[]): void => {
    message.replaceChildren(...content);
    node.append(message);
  };
  // Only the response of the most recent lookup may be shown; a slower
  // earlier request must never overwrite it.
  let lookups = 0;

  const lookUp = async (code: string): Promise<void> => {
    const lookup = ++lookups;

    if (code === '') {
      message.remove();
      return;
    }

    show('Loading...');

    try {
      const result = await fetchDiscountCode({ ...request(), code });
      if (lookup === lookups) show(...resultContent(result));
    } catch (error) {
      if (lookup !== lookups) return;
      // A 404 is the API's way of saying the code is unknown; anything else
      // is a real failure and gets the generic message.
      const notFound = error instanceof DiscountCodeError && error.notFound;
      show(
        t(
          notFound
            ? 'no_discount_code_found'
            : 'something_went_wrong_please_try_again'
        )
      );
    }
  };
  input.addEventListener('blur', () => lookUp(input.value.trim()));
  // A code entered in an earlier view shows again whether it is any good.
  const entered = form().values.discount_code;
  if (entered) void lookUp(entered.trim());

  return { node, sync: bindControl(input, 'discount_code', form) };
}
