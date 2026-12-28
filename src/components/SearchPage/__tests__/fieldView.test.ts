import { filterFieldProps } from '../../../__mocks__/filterFieldProps';
import { mountField } from '../fieldView';

let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

describe('mountField', () => {
  it.each([
    ['countries', 'select', 'select'],
    ['cities', 'list', '.bu-chips'],
    ['cities', 'radio', '.radioList'],
    ['persons_min', 'number', 'input[type="number"]'],
    ['arrival_date', 'date', 'input[type="date"]'],
    ['extra_search', 'text', 'input[type="text"]'],
    ['extra_search', 'something', 'input[type="text"]'],
    ['bedrooms_min', 'integer', 'select']
  ])('shows %s of type %s as %s', (id, type, selector) => {
    mountField(container, filterFieldProps({ field: { id, type } }));

    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild?.matches(selector)).toBe(true);
  });

  it('updates the control in place', () => {
    const field = { id: 'extra_search', type: 'text' };
    const view = mountField(container, filterFieldProps({ field }));
    const input = container.querySelector('input');

    view.update(filterFieldProps({ field, value: 'pool' }));

    expect(container.querySelector('input')).toBe(input);
    expect(input?.value).toBe('pool');
  });

  it('swaps the control when the type of the field changes', () => {
    const id = 'persons_min';
    const view = mountField(
      container,
      filterFieldProps({ field: { id, type: 'number' } })
    );

    view.update(filterFieldProps({ field: { id, type: 'select' } }));

    expect(container.querySelector('input')).toBeNull();
    expect(container.querySelector('select')).not.toBeNull();
  });

  it('leaves an empty container behind', () => {
    mountField(container, filterFieldProps({ field: {} })).destroy();

    expect(container.innerHTML).toBe('');
  });
});
