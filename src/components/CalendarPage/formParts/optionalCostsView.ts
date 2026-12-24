import { formatNumber, t } from '../../../intl';
import { el } from '../../../_lib/dom';
import { infoIcon } from '../../icons/plain';
import { createModal } from '../../Modal/modal';
import { bindControl, createCountSelect, type FieldView } from './fieldsView';
import { readField, type FormState } from './formState';
import { mountKeyedView, type PlainView } from './keyedView';

export interface OptionalCost {
  id: string;
  name: string;
  method: string;
  max_available: number;
  amount: number;
  method_name: string | null;
  description?: string;
}

export interface OptionalCostsProps {
  costs: OptionalCost[];
  /** ISO 4217 currency code the amounts are expressed in. */
  currency: string;
  form: FormState;
}

/** A yes/no extra as a two-way toggle. */
function createToggle(
  cost: OptionalCost,
  name: string,
  form: () => FormState
): FieldView {
  const option = (value: string, label: string): HTMLButtonElement => {
    const button = el('button', { type: 'button', value }, t(label));
    button.addEventListener('click', () => form().setFieldValue(name, value));
    return button;
  };
  const options = [option('0', 'no'), option('1', 'yes')];
  const hidden = el('input', { type: 'hidden', id: String(cost.id), name });

  return {
    node: el(
      'div',
      {
        class: 'bu-segmented',
        role: 'group',
        'aria-labelledby': `bu_cost_${cost.id}`
      },
      ...options,
      hidden
    ),
    sync(state) {
      const value = String(readField(state, name).value);
      options.forEach((button) =>
        button.setAttribute('aria-pressed', String(button.value === value))
      );
      hidden.value = value;
    }
  };
}

/** A countable extra as a quantity select. */
function createQuantity(
  cost: OptionalCost,
  name: string,
  form: () => FormState
): FieldView {
  const node = createCountSelect(
    { id: String(cost.id), name, class: 'bu-extra-quantity' },
    cost.max_available
  );
  return { node, sync: bindControl(node, name, form) };
}

interface CostRow {
  node: HTMLElement;
  sync: (cost: OptionalCost, currency: string, form: FormState) => void;
}

function createCostRow(cost: OptionalCost, form: () => FormState): CostRow {
  const create = cost.max_available === 1 ? createToggle : createQuantity;
  const control = create(cost, `costs[${cost.id}]`, form);
  const label = el(
    'label',
    {
      for: String(cost.id),
      id: `bu_cost_${cost.id}`,
      class: 'bu-extra-name'
    },
    cost.name
  );
  if (cost.description) {
    label.append(
      createModal({
        trigger: infoIcon(),
        content: el('p', {}, cost.description)
      })
    );
  }
  const price = el('div', { class: 'price_per bu-extra-price' });

  return {
    node: el(
      'div',
      { class: 'form-row bu-extra-row' },
      el('div', { class: 'bu-extra-info' }, label, price),
      control.node
    ),
    sync({ amount, method_name }, currency, state) {
      const formatted = formatNumber(amount, { style: 'currency', currency });
      price.textContent = `${formatted} ${method_name ?? ''}`.trim();
      control.sync(state);
    }
  };
}

const bookable = (costs: OptionalCost[]): OptionalCost[] =>
  costs.filter(
    ({ method, max_available }) =>
      !['none', 'total'].includes(method) && max_available > 0
  );

/**
 * The extras a guest can add: yes/no ones and ones with a quantity. Prices
 * change with the dates, so they are updated in place.
 */
export function mountOptionalCosts(
  container: HTMLElement,
  props: OptionalCostsProps
): PlainView<OptionalCostsProps> {
  return mountKeyedView(
    container,
    props,
    ({ costs }) => [
      costs.length > 0,
      ...bookable(costs).map(({ id, name, max_available, description }) => [
        id,
        name,
        max_available,
        description
      ])
    ],
    (latest) => {
      const { costs } = latest();
      if (costs.length === 0) return { nodes: [], sync: () => undefined };

      const rows = bookable(costs).map((cost) =>
        createCostRow(cost, () => latest().form)
      );

      return {
        nodes: [
          el(
            'div',
            { class: 'form-section bup-16 optional_house_costs' },
            el('h2', {}, t('extra_costs_bookable')),
            el('div', { class: 'bu-extras' }, ...rows.map(({ node }) => node))
          )
        ],
        // The structure holds the bookable costs, so the rows match them.
        sync: (next) =>
          bookable(next.costs).forEach((cost, index) =>
            rows[index].sync(cost, next.currency, next.form)
          )
      };
    }
  );
}
