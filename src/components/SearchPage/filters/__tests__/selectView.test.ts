import { filterFieldProps } from '../../../../__mocks__/filterFieldProps';
import type { FiltersType } from '../filter_types';
import { mountSelectFilter } from '../selectView';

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
    { id: 'AMS', name: 'Amsterdam', country_id: 'NL', region: 'NH' },
    { id: 'BER', name: 'Berlin', country_id: 'DE', region: 'BE' },
    { id: 'ROT', name: 'Rotterdam', country_id: 'NL', region: 'ZH' }
  ]
};
const regions = {
  id: 'regions',
  options: [
    { id: 'NH', name: 'Noord-Holland', country_id: 'NL' },
    { id: 'BE', name: 'Berlin', country_id: 'DE' }
  ]
};

let container: HTMLDivElement;

function select(): HTMLSelectElement {
  return container.querySelector('select') as HTMLSelectElement;
}

function visible(): string[] {
  return Array.from(select().options)
    .filter(({ hidden, disabled }) => !hidden && !disabled)
    .map(({ value }) => value);
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

describe('mountSelectFilter', () => {
  it('shows an empty option and one per value', () => {
    mountSelectFilter(
      container,
      filterFieldProps({ field: countries, value: 'NL' })
    );

    expect(select().id).toBe('countries');
    expect(select().name).toBe('countries');
    expect(select().value).toBe('NL');
    expect(
      Array.from(select().options, ({ value, text }) => [value, text])
    ).toEqual([
      ['', ''],
      ['NL', 'Netherlands'],
      ['DE', 'Germany']
    ]);
  });

  it('accepts bare numbers and numeric ids', () => {
    mountSelectFilter(
      container,
      filterFieldProps({
        field: { id: 'persons_min', options: [0, 1, { id: 73, name: 'Many' }] },
        filters: { countries: ['NL'] }
      })
    );

    expect(visible()).toEqual(['', '0', '1', '73']);
    expect(select().options[3].text).toBe('Many');
  });

  it('reports a choice once, also when a blur follows', async () => {
    const props = filterFieldProps({ field: countries });
    mountSelectFilter(container, props);

    select().focus();
    select().value = 'NL';
    select().dispatchEvent(new Event('change', { bubbles: true }));
    select().blur();
    await Promise.resolve();

    expect(props.onChange.mock.calls).toEqual([['countries', 'NL']]);
  });

  it('reports a value that is only there on blur', async () => {
    const props = filterFieldProps({ field: countries });
    mountSelectFilter(container, props);

    select().focus();
    select().value = 'DE';
    select().blur();
    await Promise.resolve();

    expect(props.onChange).toHaveBeenCalledWith('countries', 'DE');
  });

  it.each<[string, FiltersType, string[]]>([
    ['no filters', {}, ['', 'AMS', 'BER', 'ROT']],
    ['a country', { countries: ['NL'] }, ['', 'AMS', 'ROT']],
    ['empty regions', { countries: 'NL', regions: [] }, ['', 'AMS', 'ROT']],
    ['a region', { regions: 'NH' }, ['', 'AMS']],
    ['several regions', { regions: ['NH', 'BE'] }, ['', 'AMS', 'BER']]
  ])('offers the cities that fit %s', (_what, filters, expected) => {
    mountSelectFilter(container, filterFieldProps({ field: cities, filters }));

    expect(visible()).toEqual(expected);
  });

  it('offers the regions of the chosen country', () => {
    mountSelectFilter(
      container,
      filterFieldProps({ field: regions, filters: { countries: ['NL'] } })
    );

    expect(visible()).toEqual(['', 'NH']);
  });

  it('keeps the focused select and its options on an update', () => {
    const view = mountSelectFilter(
      container,
      filterFieldProps({ field: cities })
    );
    const node = select();
    const options = Array.from(node.options);
    node.focus();

    view.update(
      filterFieldProps({
        field: cities,
        filters: { countries: ['NL'] },
        value: 'ROT'
      })
    );

    expect(document.activeElement).toBe(node);
    expect(Array.from(select().options)).toEqual(options);
    expect(visible()).toEqual(['', 'AMS', 'ROT']);
    expect(select().value).toBe('ROT');
  });

  it('leaves an empty container behind', () => {
    mountSelectFilter(container, filterFieldProps({ field: cities })).destroy();

    expect(container.innerHTML).toBe('');
  });
});
