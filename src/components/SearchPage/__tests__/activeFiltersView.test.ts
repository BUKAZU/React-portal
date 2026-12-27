import type { ActiveFilter } from '../../../_lib/active_filters';
import {
  mountActiveFilters,
  type ActiveFiltersProps
} from '../activeFiltersView';

const items: ActiveFilter[] = [
  {
    key: 'countries',
    label: 'Country',
    value: 'Spain',
    text: 'Country: Spain'
  },
  { key: 'persons_min', label: 'Persons', value: '4', text: 'Persons: 4' }
];

let container: HTMLDivElement;

function propsWith(
  props: Partial<ActiveFiltersProps> = {}
): ActiveFiltersProps {
  return { items, onRemove: jest.fn(), onClear: jest.fn(), ...props };
}

function mount(props: Partial<ActiveFiltersProps> = {}) {
  return mountActiveFilters(container, propsWith(props));
}

function pill(key: string): HTMLButtonElement {
  return container.querySelector(`[data-filter-key="${key}"]`)!;
}

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

describe('mountActiveFilters', () => {
  it('shows nothing without active filters', () => {
    mount({ items: [] });

    expect(container.innerHTML).toBe('');
  });

  it('shows one pill per active filter with its text', () => {
    mount();

    const pills = container.querySelectorAll('.bu-pill');
    expect(pills).toHaveLength(2);
    expect(pills[0].textContent).toBe('Country: Spain');
    expect(pills[0].getAttribute('aria-label')).toBe('Remove Country: Spain');
    expect(pills[0].querySelector('.bu-pill-remove svg')).not.toBeNull();
  });

  it('shows the active count in the header', () => {
    mount();

    expect(
      container.querySelector('.bu-active-filters-header')?.textContent
    ).toBe('Active filters (2)Clear all');
  });

  it('calls onRemove with the filter key when a pill is clicked', () => {
    const onRemove = jest.fn();
    mount({ onRemove });

    pill('persons_min').click();

    expect(onRemove).toHaveBeenCalledWith('persons_min');
  });

  it('calls onClear when "Clear all" is clicked', () => {
    const onClear = jest.fn();
    mount({ onClear });

    container.querySelector<HTMLButtonElement>('.bu-link-button')!.click();

    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('keeps the focused pill when the other filters change', () => {
    const view = mount();
    const persons = pill('persons_min');
    persons.focus();
    const onRemove = jest.fn();

    view.update(
      propsWith({
        items: [{ ...items[1], value: '6', text: 'Persons: 6' }],
        onRemove
      })
    );

    expect(pill('countries')).toBeNull();
    expect(pill('persons_min')).toBe(persons);
    expect(document.activeElement).toBe(persons);
    expect(persons.textContent).toBe('Persons: 6');
    expect(persons.getAttribute('aria-label')).toBe('Remove Persons: 6');
    expect(container.textContent).toContain('Active filters (1)');
    persons.click();
    expect(onRemove).toHaveBeenCalledWith('persons_min');
  });

  it('disappears with the last filter and comes back with a new one', () => {
    const view = mount();

    view.update(propsWith({ items: [] }));
    expect(container.innerHTML).toBe('');

    view.update(propsWith({ items: [items[0]] }));
    expect(container.querySelectorAll('.bu-pill')).toHaveLength(1);
  });

  it('leaves an empty container behind', () => {
    mount().destroy();

    expect(container.innerHTML).toBe('');
  });
});
