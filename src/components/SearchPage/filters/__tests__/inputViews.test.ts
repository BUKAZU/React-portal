import { filterFieldProps } from '../../../../__mocks__/filterFieldProps';
import {
  mountDateFilter,
  mountNumberFilter,
  mountTextFilter
} from '../inputViews';

let container: HTMLDivElement;

function input(): HTMLInputElement {
  return container.querySelector('input') as HTMLInputElement;
}

function enter(value: string): void {
  input().value = value;
  input().dispatchEvent(new Event('input', { bubbles: true }));
}

function pressKey(key: string): void {
  input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

describe.each([
  ['text', mountTextFilter, 'pool', 'sauna'],
  ['number', mountNumberFilter, '2', '4'],
  ['date', mountDateFilter, '2025-06-20', '2025-08-01']
] as const)('the %s filter', (type, mount, first, second) => {
  const field = { id: 'some_field', type };

  it('shows the value in an input of its type', () => {
    mount(container, filterFieldProps({ field, value: first }));

    expect(input().type).toBe(type);
    expect(input().id).toBe('some_field');
    expect(input().name).toBe('some_field');
    expect(input().value).toBe(first);
  });

  it('commits what was entered when the visitor leaves the field', () => {
    const props = filterFieldProps({ field });
    mount(container, props);

    input().focus();
    enter(first);
    enter(second);
    expect(props.onChange).not.toHaveBeenCalled();
    input().blur();

    expect(props.onChange.mock.calls).toEqual([['some_field', second]]);
  });

  it('commits an empty value when the field is cleared', () => {
    const props = filterFieldProps({ field, value: first });
    mount(container, props);

    input().focus();
    enter('');
    input().blur();

    expect(props.onChange).toHaveBeenCalledWith('some_field', '');
  });

  it('commits nothing when the value did not change', () => {
    const props = filterFieldProps({ field, value: first });
    mount(container, props);

    input().focus();
    input().blur();

    expect(props.onChange).not.toHaveBeenCalled();
  });

  it('keeps the focused input and its draft on an update', () => {
    const before = filterFieldProps({ field });
    const after = filterFieldProps({ field });
    const view = mount(container, before);
    const node = input();
    node.focus();
    enter(first);

    view.update(after);

    expect(input()).toBe(node);
    expect(document.activeElement).toBe(node);
    expect(node.value).toBe(first);
    node.blur();
    expect(before.onChange).not.toHaveBeenCalled();
    expect(after.onChange).toHaveBeenCalledWith('some_field', first);
  });

  it('follows a new value from the props', () => {
    const view = mount(container, filterFieldProps({ field, value: first }));

    view.update(filterFieldProps({ field, value: second }));

    expect(input().value).toBe(second);
  });

  it('leaves an empty container behind', () => {
    mount(container, filterFieldProps({ field })).destroy();

    expect(container.innerHTML).toBe('');
  });
});

describe('mountNumberFilter', () => {
  it.each([
    ['persons_min', '10'],
    ['max_bedrooms', '5'],
    ['unknown', '']
  ])('limits %s to the maximum of the portal', (id, max) => {
    mountNumberFilter(container, filterFieldProps({ field: { id } }));

    expect(input().min).toBe('0');
    expect(input().max).toBe(max);
  });

  it('has no limit when the portal has none', () => {
    mountNumberFilter(
      container,
      filterFieldProps({
        field: { id: 'persons_min' },
        PortalSite: { max_persons: null } as never
      })
    );

    expect(input().hasAttribute('max')).toBe(false);
  });
});

describe('mountDateFilter', () => {
  it('commits the date on Enter, and not again on the blur after it', () => {
    const props = filterFieldProps({ field: { id: 'arrival_date' } });
    mountDateFilter(container, props);

    input().focus();
    enter('2025-06-15');
    pressKey('Enter');
    input().blur();

    expect(props.onChange.mock.calls).toEqual([['arrival_date', '2025-06-15']]);
  });

  it('ignores other keys', () => {
    const props = filterFieldProps({ field: { id: 'arrival_date' } });
    mountDateFilter(container, props);

    enter('2025-06-15');
    pressKey('Tab');

    expect(props.onChange).not.toHaveBeenCalled();
  });
});
