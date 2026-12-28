import { mountFilters, type FiltersProps } from '../filtersView';
import type { AppPortalSite } from '../../loadPortalSite';
import type { PlainView } from '../../CalendarPage/formParts/keyedView';
import { PortalOptions, PortalSiteType } from '../../../types';

// The controls have their own tests.
jest.mock('../fieldView', () => ({ mountField: jest.fn() }));

import { mountField } from '../fieldView';
import type { FieldProps } from '../filters/filter_types';

const mountFieldMock = mountField as jest.Mock;
let destroyedFields: string[] = [];
let lastFieldHandler: FieldProps['onChange'] | undefined;

const mockPortalSite: PortalSiteType = {
  options: {
    filtersForm: {
      show_city: false,
      show_region: false,
      show_country: false,
      show_persons: false,
      show_bathrooms: false,
      show_bedrooms: false,
      show_price: false,
      show_rating: false,
      no_results: 20,
      location: 'left',
      mode: 'grid',
      show: true,
      fixed_mobile: false
    },
    bookingFields: [],
    bookingForm: {
      adults_from_age: 18,
      children_allowed: false,
      children_from_age: 0,
      children_till_age: 12,
      babies_allowed: false,
      babies_till_age: 2,
      showDiscountCode: false,
      redirectUrl: null,
      redirectUrl_en: null,
      redirectUrl_nl: null,
      redirectUrl_de: null,
      redirectUrl_fr: null,
      redirectUrl_es: null,
      redirectUrl_it: null
    }
  },
  countries: [{ id: '12', name: 'Spain', country_id: '12' }],
  regions: [{ id: '5', name: 'Andalucía', country_id: '12' }],
  cities: [{ id: 'NER', name: 'Nerja', country_id: '12', region: '5' }],
  max_persons: 10,
  name: 'Test Portal',
  max_bedrooms: 5,
  max_bathrooms: 3,
  max_weekprice: 5000
} as any;

const mockOptions: PortalOptions = mockPortalSite.options as any;

const defaultSearchFields = [
  { id: 'countries', type: 'select', label: 'Country' },
  { id: 'cities', type: 'list', label: 'City' },
  { id: 'persons_min', type: 'select', label: 'Persons', max: 6 }
];

const locationSearchFields = [
  { id: 'countries', type: 'select', label: 'Country' },
  { id: 'regions', type: 'select', label: 'Region' },
  { id: 'cities', type: 'list', label: 'City' }
];

let container: HTMLDivElement;
let view: PlainView<FiltersProps> | null;

type SearchFields = NonNullable<PortalOptions['searchFields']>;

function withFields(searchFields: SearchFields): PortalOptions {
  return { ...mockOptions, searchFields };
}

function filtersProps(props: Partial<FiltersProps> = {}): FiltersProps {
  return {
    filters: {},
    onFilterChange: jest.fn(),
    PortalSite: mockPortalSite as unknown as AppPortalSite,
    options: withFields(defaultSearchFields),
    ...props
  };
}

/** Mounts the panel, or updates the one that is there. */
function renderFilters(props?: Partial<FiltersProps>) {
  if (view) view.update(filtersProps(props));
  else view = mountFilters(container, filtersProps(props));
}

function renderedFieldIds(): string[] {
  return Array.from(container.querySelectorAll('[data-testid="field"]')).map(
    (el) => el.getAttribute('data-field') as string
  );
}

beforeEach(() => {
  (window as any).__localeId__ = 'en';
  lastFieldHandler = undefined;
  destroyedFields = [];
  mountFieldMock.mockReset();
  mountFieldMock.mockImplementation((host: HTMLElement, props: FieldProps) => {
    lastFieldHandler = props.onChange;
    const node = document.createElement('div');
    node.dataset.testid = 'field';
    node.dataset.field = props.field.id;
    host.replaceChildren(node);
    return {
      update: (next: FieldProps) => {
        lastFieldHandler = next.onChange;
      },
      destroy: () => {
        destroyedFields.push(props.field.id);
        host.replaceChildren();
      }
    };
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  view = null;
});

afterEach(() => {
  view?.destroy();
  container.remove();
});

describe('Filters', () => {
  it('should render a filters button', () => {
    renderFilters();

    const button = container.querySelector('.filters-button');
    expect(button).not.toBeNull();
    expect(button?.querySelector('.bu-badge')).toBeNull();
  });

  it('should render the filters container with a header', () => {
    renderFilters();

    expect(container.querySelector('.filters')).not.toBeNull();
    expect(container.querySelector('.filters-title')?.textContent).toBe(
      'Filters'
    );
  });

  it('should show a control for each searchField', () => {
    renderFilters();

    expect(renderedFieldIds()).toEqual(['countries', 'cities', 'persons_min']);
  });

  it('should point the label at the control only when one exists', () => {
    renderFilters();

    const labels = Array.from(container.querySelectorAll('.bu-field label'));
    expect(labels.map((l) => l.id)).toEqual([
      'countries-label',
      'cities-label',
      'persons_min-label'
    ]);
    // select and select: labelable; list (chips): named via aria-labelledby
    expect(labels.map((l) => l.getAttribute('for'))).toEqual([
      'countries',
      null,
      'persons_min'
    ]);
    expect(mountFieldMock.mock.calls[1][1]).toMatchObject({
      field: { id: 'cities', options: [{ id: 'NER', name: 'Nerja' }] },
      labelId: 'cities-label',
      value: ''
    });
  });

  it('should render no fields when searchFields is missing', () => {
    renderFilters({ options: mockOptions });

    expect(renderedFieldIds()).toEqual([]);
  });

  it('should show no active-filters block without filters', () => {
    renderFilters();

    expect(container.querySelector('.bu-active-filters')).toBeNull();
  });

  it('should toggle showOnMobile class when filters button is clicked', () => {
    renderFilters();

    const filtersButton = container.querySelector(
      '.filters-button'
    ) as HTMLElement;
    const filtersDiv = container.querySelector('.filters') as HTMLElement;

    expect(filtersDiv.className).not.toContain('showOnMobile');
    expect(filtersButton.getAttribute('aria-expanded')).toBe('false');

    filtersButton.click();

    expect(filtersDiv.className).toContain('showOnMobile');
    expect(filtersButton.getAttribute('aria-expanded')).toBe('true');
  });

  it('should close the panel with the close button', () => {
    renderFilters();

    (container.querySelector('.filters-button') as HTMLElement).click();
    (container.querySelector('.filters-close') as HTMLElement).click();

    expect(container.querySelector('.filters')?.className).not.toContain(
      'showOnMobile'
    );
  });

  describe('with active filters', () => {
    const filters = { countries: '12', persons_min: '4' };

    it('should show a pill per active filter and hide their fields', () => {
      renderFilters({ filters });

      const pills = Array.from(container.querySelectorAll('.bu-pill')).map(
        (pill) => pill.textContent
      );
      expect(pills).toEqual(['Country: Spain', 'Persons: 4']);
      expect(renderedFieldIds()).toEqual(['cities']);
    });

    it('should show the active count on the mobile filters button', () => {
      renderFilters({ filters });

      expect(
        container.querySelector('.filters-button .bu-badge')?.textContent
      ).toBe('2');
    });

    it('should drop only the clicked filter when its pill is removed', () => {
      const onFilterChange = jest.fn();
      renderFilters({ filters, onFilterChange });

      (
        container.querySelector('[data-filter-key="countries"]') as HTMLElement
      ).click();

      expect(onFilterChange).toHaveBeenCalledWith({ persons_min: '4' });
      expect('countries' in onFilterChange.mock.calls[0][0]).toBe(false);
    });

    it('should clear every filter with "Clear all"', () => {
      const onFilterChange = jest.fn();
      renderFilters({ filters, onFilterChange });

      (container.querySelector('.bu-link-button') as HTMLElement).click();

      expect(onFilterChange).toHaveBeenCalledWith({});
    });
  });

  describe('saving a field value', () => {
    // Field is mocked; call the handler it receives directly.
    it('should add the value to the filters', () => {
      const onFilterChange = jest.fn();
      renderFilters({ filters: { countries: '12' }, onFilterChange });

      lastFieldHandler?.('persons_min', '4');

      expect(onFilterChange).toHaveBeenCalledWith({
        countries: '12',
        persons_min: '4'
      });
    });

    it('should remove the key when the value is cleared', () => {
      const onFilterChange = jest.fn();
      renderFilters({
        filters: { countries: '12', cities: 'NER' },
        onFilterChange
      });

      lastFieldHandler?.('cities', null);

      expect(onFilterChange).toHaveBeenCalledWith({ countries: '12' });
    });
  });

  describe('country > region > city chain', () => {
    function renderLocationFilters(
      filters: Record<string, string>,
      onFilterChange: jest.Mock
    ) {
      renderFilters({
        filters,
        onFilterChange,
        options: { ...mockOptions, searchFields: locationSearchFields } as any
      });
    }

    it('should pick the country along with a city', () => {
      const onFilterChange = jest.fn();
      renderLocationFilters({}, onFilterChange);

      lastFieldHandler?.('cities', 'NER');

      expect(onFilterChange).toHaveBeenCalledWith({
        cities: 'NER',
        regions: '5',
        countries: '12'
      });
    });

    it('should show pills for the inferred parents and hide their fields', () => {
      renderLocationFilters(
        { cities: 'NER', regions: '5', countries: '12' },
        jest.fn()
      );

      const pills = Array.from(container.querySelectorAll('.bu-pill')).map(
        (pill) => pill.textContent
      );
      expect(pills).toEqual([
        'Country: Spain',
        'Region: Andalucía',
        'City: Nerja'
      ]);
      expect(renderedFieldIds()).toEqual([]);
    });

    it('should clear region and city when the country pill is removed', () => {
      const onFilterChange = jest.fn();
      renderLocationFilters(
        { cities: 'NER', regions: '5', countries: '12' },
        onFilterChange
      );

      (
        container.querySelector('[data-filter-key="countries"]') as HTMLElement
      ).click();

      expect(onFilterChange).toHaveBeenCalledWith({});
    });

    it('should clear only the city when the region pill is removed', () => {
      const onFilterChange = jest.fn();
      renderLocationFilters(
        { cities: 'NER', regions: '5', countries: '12' },
        onFilterChange
      );

      (
        container.querySelector('[data-filter-key="regions"]') as HTMLElement
      ).click();

      expect(onFilterChange).toHaveBeenCalledWith({ countries: '12' });
    });
  });

  it('should apply filters-hidden class when filtersForm.show is false', () => {
    const hiddenOptions: PortalOptions = {
      ...mockOptions,
      filtersForm: { ...mockOptions.filtersForm, show: false }
    } as any;

    renderFilters({
      options: { ...hiddenOptions, searchFields: defaultSearchFields } as any
    });

    const filtersDiv = container.querySelector('.filters-hidden');
    expect(filtersDiv).not.toBeNull();
  });

  it('should show filters when filtersForm.show is undefined', () => {
    const filtersFormWithoutShow = { ...mockOptions.filtersForm };
    delete filtersFormWithoutShow.show;
    const optionsWithoutShow: PortalOptions = {
      ...mockOptions,
      filtersForm: filtersFormWithoutShow
    };

    renderFilters({
      options: { ...optionsWithoutShow, searchFields: defaultSearchFields }
    });

    const filtersDiv = container.querySelector('.filters');
    const hiddenDiv = container.querySelector('.filters-hidden');
    const fields = container.querySelectorAll('[data-testid="field"]');
    expect(filtersDiv).not.toBeNull();
    expect(hiddenDiv).toBeNull();
    expect(fields.length).toBe(defaultSearchFields.length);
  });

  it('should render no sheet chrome when fixed_mobile is off', () => {
    renderFilters({ filters: { countries: '12' } });

    expect(container.querySelector('.bu-filters-fab')).toBeNull();
    expect(container.querySelector('.bu-filters-sheet')).toBeNull();
    expect(container.querySelector('.bu-filters-apply')).toBeNull();
    expect(container.querySelector('.filters-button .bu-badge')).not.toBeNull();
  });

  describe('with fixed_mobile', () => {
    const fixedOptions = {
      ...mockOptions,
      filtersForm: { ...mockOptions.filtersForm, fixed_mobile: true },
      searchFields: defaultSearchFields
    } as any;

    function renderFixed(filters: Record<string, string> = {}) {
      renderFilters({ options: fixedOptions, filters });
    }

    function panel(): HTMLElement {
      return container.querySelector('#bu-filters-panel') as HTMLElement;
    }

    it('should render a floating pill button with the active count', () => {
      renderFixed({ countries: '12', persons_min: '4' });

      const fab = container.querySelector('.bu-filters-fab') as HTMLElement;
      expect(fab).not.toBeNull();
      expect(container.querySelector('.filters-button')).toBeNull();
      expect(fab.textContent).toContain('Filters');
      expect(fab.querySelector('.bu-badge')?.textContent).toBe('2');
      expect(fab.getAttribute('aria-controls')).toBe('bu-filters-panel');
      expect(fab.getAttribute('aria-expanded')).toBe('false');
    });

    it('should show the sliders icon on the floating button only', () => {
      renderFixed();
      expect(container.querySelector('.bu-filters-fab svg')).not.toBeNull();

      renderFilters();
      expect(container.querySelector('.filters-button')).not.toBeNull();
      expect(container.querySelector('.filters-button svg')).toBeNull();

      renderFixed();
      expect(
        container.querySelector('.bu-filters-fab')?.firstElementChild?.tagName
      ).toBe('svg');
    });

    it('should leave the text of a pressed button alone on an update', () => {
      renderFixed({ countries: '12' });
      const texts = () =>
        ['.bu-filters-apply', '.bu-link-button', '.bu-pill span'].map(
          (selector) => container.querySelector(selector)?.firstChild
        );
      const before = texts();
      expect(before.every(Boolean)).toBe(true);

      renderFixed({ countries: '12', persons_min: '4' });

      texts().forEach((text, index) => expect(text).toBe(before[index]));
    });

    it('should keep the sheet closed until the pill is pressed', () => {
      renderFixed();

      expect(panel().className).toContain('bu-filters-sheet');
      expect(panel().className).not.toContain('showOnMobile');
      expect(
        container.querySelector('[data-testid="filters-backdrop"]')
      ).toBeNull();

      (container.querySelector('.bu-filters-fab') as HTMLElement).click();

      expect(panel().className).toContain('showOnMobile');
      expect(
        container.querySelector('[data-testid="filters-backdrop"]')
      ).not.toBeNull();
      expect(
        container
          .querySelector('.bu-filters-fab')
          ?.getAttribute('aria-expanded')
      ).toBe('true');
    });

    it.each([
      ['the backdrop', '[data-testid="filters-backdrop"]'],
      ['the close button', '.filters-close'],
      ['the show-results button', '.bu-filters-apply']
    ])('should close the sheet from %s', (_what, selector) => {
      renderFixed();
      (container.querySelector('.bu-filters-fab') as HTMLElement).click();

      (container.querySelector(selector) as HTMLElement).click();

      expect(panel().className).not.toContain('showOnMobile');
      expect(
        container.querySelector('[data-testid="filters-backdrop"]')
      ).toBeNull();
    });

    it('should close the sheet on Escape', () => {
      renderFixed();
      (container.querySelector('.bu-filters-fab') as HTMLElement).click();

      panel().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );

      expect(panel().className).not.toContain('showOnMobile');
    });

    it('should ignore other keys', () => {
      renderFixed();
      (container.querySelector('.bu-filters-fab') as HTMLElement).click();

      panel().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      );

      expect(panel().className).toContain('showOnMobile');
    });

    it('should label the footer button', () => {
      renderFixed();

      expect(container.querySelector('.bu-filters-apply')?.textContent).toBe(
        'Show results'
      );
    });
  });

  describe('when the props change', () => {
    const field = (id: string) => container.querySelector(`#field-${id}`);

    it('keeps the elements that stay, and the focus', () => {
      renderFilters();
      const cities = field('cities');
      const button = container.querySelector(
        '.filters-button'
      ) as HTMLButtonElement;
      button.click();
      button.focus();

      renderFilters({ filters: { countries: '12' } });

      expect(document.activeElement).toBe(button);
      expect(button.textContent).toBe('Filters1');
      expect(field('cities')).toBe(cities);
      expect(field('countries')).toBeNull();
      expect(container.querySelector('.filters')?.className).toContain(
        'showOnMobile'
      );

      renderFilters();

      expect(button.textContent).toBe('Filters');
      expect(renderedFieldIds()).toEqual([
        'countries',
        'cities',
        'persons_min'
      ]);
      expect(field('cities')).toBe(cities);
    });

    it('saves a value along with the latest filters', () => {
      const onFilterChange = jest.fn();
      renderFilters();
      renderFilters({ filters: { persons_min: '4' }, onFilterChange });

      lastFieldHandler?.('countries', '12');

      expect(onFilterChange).toHaveBeenCalledWith({
        countries: '12',
        persons_min: '4'
      });
    });

    it('follows the type and label of a field', () => {
      const searchFields = (type: string, label: string | null) =>
        withFields([{ id: 'x', type, label }]);
      renderFilters({ options: searchFields('select', 'Before') });
      const label = container.querySelector('.bu-field label');
      expect(label?.getAttribute('for')).toBe('x');

      renderFilters({ options: searchFields('list', 'After') });
      expect(label?.getAttribute('for')).toBeNull();
      expect(label?.textContent).toBe('After');

      renderFilters({ options: searchFields('list', null) });
      expect(label?.textContent).toBe('');
    });
  });

  it('shows a field that is configured twice once, as it comes first', () => {
    const field = (id: string, label: string) => ({ id, type: 'text', label });
    renderFilters({
      options: withFields([
        field('a', 'First'),
        field('a', 'Second'),
        field('b', 'Other')
      ])
    });

    expect(renderedFieldIds()).toEqual(['a', 'b']);
    expect(
      Array.from(
        container.querySelectorAll('.bu-field label'),
        (label) => label.textContent
      )
    ).toEqual(['First', 'Other']);
  });

  it('cleans up the control of a field that leaves, and the rest at the end', () => {
    renderFilters();

    renderFilters({ filters: { countries: '12' } });
    expect(destroyedFields).toEqual(['countries']);

    view?.destroy();
    expect(destroyedFields).toEqual(['countries', 'cities', 'persons_min']);
  });

  it('leaves nothing behind', () => {
    renderFilters();
    (container.querySelector('.filters-button') as HTMLElement).click();
    const panel = container.querySelector('.filters');

    view?.destroy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(container.innerHTML).toBe('');
    // Still open: nothing listened to the key any more.
    expect(panel?.className).toContain('showOnMobile');
  });
});
