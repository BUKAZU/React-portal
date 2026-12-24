import { t } from '../../../intl';
import { el } from '../../../_lib/dom';
import type { HouseType } from '../../../types';
import {
  createDiscountCodeField,
  type DiscountCodeRequest
} from './discountCodeView';
import { bindControl, createErrorLine, type FieldView } from './fieldsView';
import type { FormState } from './formState';
import { mountKeyedView, type PlainView } from './keyedView';

export interface DiscountProps {
  house: Pick<HouseType, 'discounts' | 'discounts_info'>;
  showDiscountCode: boolean;
  request: DiscountCodeRequest;
  form: FormState;
}

/**
 * The percentages to choose from. No discount is always one of them: without
 * it the select shows the first percentage while none is applied.
 */
function discountOptions(discounts: string): string[] {
  const options = discounts.split(',').map((discount) => discount.trim());
  return options.includes('0') ? options : ['0', ...options];
}

/** The select with the house's percentages and the reason for the discount. */
function createDiscountFields(
  discounts: string[],
  info: string | null,
  form: () => FormState
): { nodes: HTMLElement[]; sync: FieldView['sync'] } {
  const select = el(
    'select',
    { id: 'discount', name: 'discount' },
    ...discounts.map((discount) =>
      el('option', { value: discount }, `${discount}%`)
    )
  );
  const reason = el('input', {
    id: 'discount_reason',
    name: 'discount_reason'
  });
  const row = (label: string, control: HTMLElement): HTMLElement =>
    el(
      'div',
      { class: 'form-row inline' },
      el('label', { for: control.id }, t(label)),
      control
    );
  const reasonRow = row('discount_reason', reason);
  const nodes = [row('discount', select), reasonRow];
  if (info) nodes.push(el('div', { class: 'bu-discount-info' }, info));

  const showDiscount = bindControl(select, 'discount', form);
  const showReason = bindControl(reason, 'discount_reason', form);
  const showError = createErrorLine(reasonRow);

  return {
    nodes,
    sync(state) {
      showDiscount(state);
      showReason(state);
      showError(state.errors.discount_reason);
    }
  };
}

/**
 * Folded away behind "Have a discount code?" so most visitors never see the
 * fields; open from the start when a discount is already in the values.
 */
export function mountDiscount(
  container: HTMLElement,
  props: DiscountProps
): PlainView<DiscountProps> {
  const { discount, discount_code } = props.form.values;
  let open = Number(discount) > 0 || discount_code !== '';

  return mountKeyedView(
    container,
    props,
    ({ house, showDiscountCode }) => [
      house.discounts,
      house.discounts_info,
      showDiscountCode
    ],
    (latest) => {
      const { house, showDiscountCode } = latest();
      const form = () => latest().form;
      const nodes: HTMLElement[] = [];
      const syncs: FieldView['sync'][] = [];

      if (house.discounts && house.discounts !== '0') {
        const fields = createDiscountFields(
          discountOptions(house.discounts),
          house.discounts_info,
          form
        );
        nodes.push(...fields.nodes);
        syncs.push(fields.sync);
      }
      if (showDiscountCode) {
        const field = createDiscountCodeField(form, () => latest().request);
        nodes.push(field.node);
        syncs.push(field.sync);
      }
      if (nodes.length === 0) return { nodes, sync: () => undefined };

      const toggle = el('button', {
        type: 'button',
        class: 'bu-link-button bu-discount-toggle'
      });
      const fields = el('div', { class: 'bu-discount-fields' }, ...nodes);
      const section = el(
        'div',
        { class: 'form-section bup-16 bu-discount' },
        el(
          'div',
          { class: 'bu-section-head' },
          el('h2', {}, t('discount')),
          toggle
        )
      );
      const fold = (): void => {
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? t('hide') : t('have_discount_code');
        if (open) section.append(fields);
        else fields.remove();
      };
      toggle.addEventListener('click', () => {
        open = !open;
        fold();
      });
      fold();

      return {
        nodes: [section],
        sync: (next) => syncs.forEach((sync) => sync(next.form))
      };
    }
  );
}
