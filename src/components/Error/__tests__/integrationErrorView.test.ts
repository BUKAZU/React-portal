import {
  findIntegrationErrors,
  mountIntegrationError
} from '../integrationErrorView';
import type { FiltersType } from '../../SearchPage/filters/filter_types';

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('findIntegrationErrors', () => {
  it.each([
    ['a plain setup', {}],
    ['a BCP-47 locale', { locale: 'nl-NL' }],
    ['English', { locale: 'en-GB' }],
    ['the articles page', { pageType: 'articles' }],
    ['the reviews page', { pageType: 'reviews' }],
    ['a map with an object code', { pageType: 'map', objectCode: 'A' }],
    ['filters', { filters: { persons_min: '2' } }]
  ])('accepts %s', (_name, settings) => {
    expect(
      findIntegrationErrors({ portalCode: 'P', locale: 'en', ...settings })
    ).toEqual([]);
    expect(console.error).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each([
    [
      { portalCode: '' },
      'No portal code is specified, so portal is not working'
    ],
    [{ pageType: 'unknown' }, "'unknown' is not a valid page"],
    [{ pageType: 'map' }, 'The map page needs an object code']
  ])('finds and logs what is wrong with %j', (settings, message) => {
    expect(
      findIntegrationErrors({ portalCode: 'P', locale: 'en', ...settings })
    ).toEqual([message]);
    expect(console.error).toHaveBeenCalledWith(message);
  });

  it('finds everything that is wrong', () => {
    expect(
      findIntegrationErrors({ portalCode: '', locale: 'en', pageType: 'map' })
    ).toHaveLength(2);
  });

  it.each(['pt-BR', 'eng'])('only warns for the locale %s', (locale) => {
    expect(findIntegrationErrors({ portalCode: 'P', locale })).toEqual([]);
    expect(console.warn).toHaveBeenCalledWith(
      `Locale '${locale}' is not supported, defaulting to English`
    );
  });

  it('only logs a missing locale and filters that are not an object', () => {
    const filters = [] as unknown as FiltersType;

    expect(findIntegrationErrors({ portalCode: 'P', filters })).toEqual([]);
    expect(console.warn).toHaveBeenCalledWith(
      'No locale is set; defaulting to English.'
    );
    expect(console.error).toHaveBeenCalledWith(
      'Filters variable is not an object',
      filters
    );
  });
});

describe('mountIntegrationError', () => {
  it('lists the messages as text, and builds them again only for others', () => {
    const container = document.createElement('div');
    const items = () =>
      Array.from(container.querySelectorAll('li'), (item) => item.textContent);
    const view = mountIntegrationError(container, {
      messages: ['First', '<b>Second</b>']
    });
    expect(container.querySelector('h2')!.textContent).toBe(
      'Something went wrong please try again'
    );
    expect(items()).toEqual(['First', '<b>Second</b>']);

    const first = container.querySelector('li');
    view.update({ messages: ['First', '<b>Second</b>'] });
    expect(container.querySelector('li')).toBe(first);

    view.update({ messages: ['Third'] });
    expect(items()).toEqual(['Third']);

    view.destroy();
    expect(container.childNodes).toHaveLength(0);
  });
});
