import { mountArticlesPage } from '../articlesPage';
import { mountArticlesView } from '../articlesPageView';

jest.mock('../articlesPage', () => ({ mountArticlesPage: jest.fn() }));

const props = { portalCode: 'P', apiUrl: 'https://a.test', locale: 'en' };
const currencies = { multi_currency: false, default: 'EUR', allowed: ['EUR'] };

describe('mountArticlesView', () => {
  it('starts over only for other props, and cleans up', () => {
    const close = jest.fn();
    (mountArticlesPage as jest.Mock).mockReturnValue(close);
    const container = document.createElement('div');

    const view = mountArticlesView(container, { ...props, currencies });
    const node = container.querySelector('.bu-articles');
    expect(mountArticlesPage).toHaveBeenCalledWith(node, props, currencies);

    // Every load of the settings makes a new object, also with equal currencies.
    view.update({ ...props, currencies: { ...currencies } });
    expect(mountArticlesPage).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();

    view.update({ ...props, locale: 'nl', currencies });
    expect(close).toHaveBeenCalledTimes(1);
    expect(mountArticlesPage).toHaveBeenLastCalledWith(
      node,
      { ...props, locale: 'nl' },
      currencies
    );

    view.destroy();
    expect(close).toHaveBeenCalledTimes(2);
    expect(container.childNodes).toHaveLength(0);
  });
});
