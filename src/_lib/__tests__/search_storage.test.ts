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
