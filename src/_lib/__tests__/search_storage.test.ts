import {
  readStoredFilters,
  readStoredPage,
  storeFilters,
  storePage
} from '../search_storage';

afterEach(() => {
  jest.restoreAllMocks();
  window.localStorage.clear();
});

describe('search storage', () => {
  it('remembers the filters and the page', () => {
    storeFilters({ countries: '12' });
    storePage(3);

    expect(readStoredFilters()).toEqual({ countries: '12' });
    expect(readStoredPage()).toBe(3);
  });

  it('keeps the search of each preset apart', () => {
    storeFilters({ persons_min: '4' }, { countries: '1' });
    storePage(3, { countries: '1' });

    expect(readStoredFilters({ countries: '1' })).toEqual({ persons_min: '4' });
    expect(readStoredPage({ countries: '1' })).toBe(3);
    for (const preset of [{ countries: '2' }, {}, undefined]) {
      expect(readStoredFilters(preset)).toBeNull();
      expect(readStoredPage(preset)).toBe(0);
    }
  });

  it('starts without filters on the first page', () => {
    expect(readStoredFilters()).toBeNull();
    expect(readStoredPage()).toBe(0);
  });

  it.each(['{bad', '"text"', '[1]', 'null'])(
    'ignores stored filters it cannot use: %s',
    (stored) => {
      window.localStorage.setItem('bukazuFilters', stored);
      expect(readStoredFilters()).toBeNull();
    }
  );

  it('leaves out stored values of the wrong type', () => {
    window.localStorage.setItem(
      'bukazuFilters',
      JSON.stringify({
        countries: 12,
        regions: ['5', 6, null, {}],
        cities: [],
        properties: 5,
        arrival_date: ['2026-07-01'],
        persons_min: null,
        extra_search: { a: 1 },
        category_3: '8'
      })
    );
    expect(readStoredFilters()).toEqual({
      countries: '12',
      regions: ['5', 6],
      category_3: '8'
    });
  });

  it('keeps a list of properties', () => {
    storeFilters({ properties: ['1', '2'] });
    expect(readStoredFilters()).toEqual({ properties: ['1', '2'] });
  });

  it.each(['nonsense', '-2'])('ignores a page it cannot use: %s', (stored) => {
    window.localStorage.setItem('bukazuActivePage', stored);
    expect(readStoredPage()).toBe(0);
  });

  it('survives blocked storage', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);

    expect(readStoredFilters()).toBeNull();
    expect(readStoredPage()).toBe(0);
    expect(() => storeFilters({})).not.toThrow();
    expect(() => storePage(1)).not.toThrow();
  });
});
