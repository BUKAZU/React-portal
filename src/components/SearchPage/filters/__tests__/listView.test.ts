import { filterFieldProps } from '../../../../__mocks__/filterFieldProps';
import { mountListFilter } from '../listView';

const countries = {
  id: 'countries',
  options: [
    { id: 'NL', name: 'Netherlands', country_id: 'NL' },
    { id: 'DE', name: 'Germany', country_id: 'DE' }
  ]
};
const cities = {
  id: 'cities',
  options: [
    { id: 'AMS', name: 'Amsterdam', country_id: 'NL' },
    { id: 'BER', name: 'Berlin', country_id: 'DE' }
  ]
};

let container: HTMLDivElement;

function group(): HTMLElement {
  return container.querySelector('.bu-chips') as HTMLElement;
}

function chip(value: string): HTMLButtonElement {
  return container.querySelector(
    `.bu-chip[data-value="${value}"]`
  ) as HTMLButtonElement;
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

describe('mountListFilter', () => {
  it('shows a chip per option and marks the picked one', () => {
    mountListFilter(
      container,
      filterFieldProps({ field: countries, value: 'NL' })
    );

    expect(Array.from(group().children, (c) => c.textContent)).toEqual([
      'Netherlands',
      'Germany'
    ]);
    expect(chip('NL').getAttribute('aria-pressed')).toBe('true');
    expect(chip('DE').getAttribute('aria-pressed')).toBe('false');
  });

  it('picks a chip, and clears the filter when it is clicked again', () => {
    const props = filterFieldProps({ field: countries });
    const view = mountListFilter(container, props);

    chip('NL').click();
    view.update({ ...props, value: 'NL' });
    chip('NL').click();

    expect(props.onChange.mock.calls).toEqual([
      ['countries', 'NL'],
      ['countries', null]
    ]);
  });

  it('hides cities of other countries, keeping the focused chip', () => {
    const view = mountListFilter(
      container,
      filterFieldProps({ field: cities })
    );
    const amsterdam = chip('AMS');
    amsterdam.focus();
    expect(container.querySelectorAll('.bu-disabled')).toHaveLength(0);

    view.update(
      filterFieldProps({ field: cities, filters: { countries: ['NL'] } })
    );

    expect(chip('BER').disabled).toBe(true);
    expect(chip('BER').classList.contains('bu-disabled')).toBe(true);
    expect(chip('AMS').disabled).toBe(false);
    expect(chip('AMS').classList.contains('bu-disabled')).toBe(false);
    expect(document.activeElement).toBe(amsterdam);
  });

  it('does not hide options of fields that are not a place', () => {
    mountListFilter(
      container,
      filterFieldProps({
        field: { id: 'category_1', options: [{ id: 7, name: 'Sauna' }] },
        filters: { countries: ['NL'] }
      })
    );

    expect(chip('7').disabled).toBe(false);
  });

  it('names the group after the visible label', () => {
    mountListFilter(
      container,
      filterFieldProps({ field: countries, labelId: 'countries-label' })
    );

    expect(group().getAttribute('role')).toBe('group');
    expect(group().getAttribute('aria-labelledby')).toBe('countries-label');
  });

  it('leaves an empty container behind', () => {
    mountListFilter(container, filterFieldProps({ field: cities })).destroy();

    expect(container.innerHTML).toBe('');
  });
});
