import { filterFieldProps } from '../../../../__mocks__/filterFieldProps';
import { mountRadioFilter } from '../radioView';

const cities = {
  id: 'cities',
  options: [
    { id: 'AMS', name: 'Amsterdam', country_id: 'NL' },
    { id: 'BER', name: 'Berlin', country_id: 'DE' }
  ]
};

let container: HTMLDivElement;

function radios(): HTMLInputElement[] {
  return Array.from(container.querySelectorAll('input[type="radio"]'));
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

describe('mountRadioFilter', () => {
  it('shows a labelled radio per option in a named group', () => {
    mountRadioFilter(
      container,
      filterFieldProps({ field: cities, labelId: 'cities-label' })
    );

    const group = container.querySelector('.radioList') as HTMLElement;
    expect(group.getAttribute('role')).toBe('radiogroup');
    expect(group.getAttribute('aria-labelledby')).toBe('cities-label');
    expect(radios().map(({ name, value }) => [name, value])).toEqual([
      ['cities', 'AMS'],
      ['cities', 'BER']
    ]);
    expect(radios().map((radio) => radio.labels?.[0].textContent)).toEqual([
      'Amsterdam',
      'Berlin'
    ]);
  });

  it('accepts bare values, which belong to no country', () => {
    mountRadioFilter(
      container,
      filterFieldProps({
        field: { id: 'persons_min', options: ['2', 4] },
        filters: { countries: ['NL'] }
      })
    );

    expect(radios().map(({ value }) => value)).toEqual(['2', '4']);
    expect(radios().some(({ disabled }) => disabled)).toBe(false);
  });

  it('hides options of other countries, keeping the focused radio', () => {
    const view = mountRadioFilter(
      container,
      filterFieldProps({ field: cities })
    );
    const [amsterdam] = radios();
    amsterdam.focus();

    view.update(
      filterFieldProps({ field: cities, filters: { countries: ['NL'] } })
    );

    expect(radios().map(({ disabled }) => disabled)).toEqual([false, true]);
    expect(container.querySelector('.bu-disabled')?.textContent).toBe('Berlin');
    expect(document.activeElement).toBe(amsterdam);
  });

  it('keeps its labels apart from those of another field', () => {
    const other = document.createElement('div');
    container.append(other);
    const own = container.appendChild(document.createElement('div'));
    const options = [1, 2];
    const persons = filterFieldProps({ field: { id: 'persons_min', options } });
    const bedrooms = filterFieldProps({
      field: { id: 'bedrooms_min', options }
    });
    mountRadioFilter(other, persons);
    mountRadioFilter(own, bedrooms);

    own.querySelectorAll('label')[1].click();

    expect(persons.onChange).not.toHaveBeenCalled();
    expect(bedrooms.onChange).toHaveBeenCalledWith('bedrooms_min', '2');
  });

  it('reports the picked option', () => {
    const props = filterFieldProps({ field: cities });
    mountRadioFilter(container, props);

    radios()[0].click();

    expect(props.onChange.mock.calls).toEqual([['cities', 'AMS']]);
  });

  it('picks nothing when the visitor only passes over a radio', () => {
    const props = filterFieldProps({ field: cities });
    mountRadioFilter(container, props);

    radios()[0].focus();
    radios()[0].blur();

    expect(props.onChange).not.toHaveBeenCalled();
  });

  it('leaves an empty container behind', () => {
    mountRadioFilter(container, filterFieldProps({ field: cities })).destroy();

    expect(container.innerHTML).toBe('');
  });
});
