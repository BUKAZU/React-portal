import { mountArticlesPage } from '../articlesPage';
import { createOrderView } from '../orderView';
import { createSearchView } from '../searchView';
import { createStatusView } from '../statusView';
import { article, config } from '../../../__mocks__/articleFixtures';

jest.mock('../orderView', () => ({ createOrderView: jest.fn() }));
jest.mock('../searchView', () => ({ createSearchView: jest.fn() }));
jest.mock('../statusView', () => ({ createStatusView: jest.fn() }));

const searching = createSearchView as jest.Mock;
const ordering = createOrderView as jest.Mock;
const status = createStatusView as jest.Mock;

describe('articles page', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    searching.mockImplementation(() => document.createElement('div'));
    ordering.mockImplementation(() => document.createElement('div'));
    status.mockImplementation(() => document.createElement('div'));
    window.history.replaceState(null, '', '/');
  });

  it('moves from search to order to status and back', () => {
    const container = document.createElement('div');
    const unmount = mountArticlesPage(container, config);
    const search = searching.mock.calls[0][0];
    expect(search.isActive()).toBe(true);

    const choice = { ...search.choice, quantity: 2 };
    search.onChoice(choice);
    search.onOrder(article());
    expect(search.isActive()).toBe(false);
    expect(ordering.mock.calls[0][0].choice).toEqual(choice);

    ordering.mock.calls[0][0].onBack();
    expect(searching).toHaveBeenCalledTimes(2);

    ordering.mock.calls[0][0].onPlaced('tok');
    expect(window.location.search).toBe('?bu_order=tok');
    status.mock.calls[0][0].onDone();
    expect(window.location.search).toBe('');
    expect(searching).toHaveBeenCalledTimes(3);

    unmount();
    expect(container.childNodes).toHaveLength(0);
    expect(searching.mock.calls[2][0].isActive()).toBe(false);
  });

  it('offers and remembers currencies on a multi-currency portal', () => {
    const currencies = {
      multi_currency: true,
      default: 'EUR',
      allowed: ['EUR', 'GBP']
    };
    window.localStorage.clear();
    mountArticlesPage(document.createElement('div'), config, currencies);
    const search = searching.mock.calls[0][0];
    expect(search.currencies).toEqual(['EUR', 'GBP']);
    expect(search.choice.currency).toBe('EUR');

    search.onChoice({ ...search.choice, currency: 'GBP' });
    mountArticlesPage(document.createElement('div'), config, currencies);
    expect(searching.mock.calls[1][0].choice.currency).toBe('GBP');
  });

  it('opens the status when returning from payment', () => {
    window.history.replaceState(null, '', '/?bu_order=tok');
    mountArticlesPage(document.createElement('div'), config);
    expect(status.mock.calls[0][0].token).toBe('tok');
    expect(searching).not.toHaveBeenCalled();
  });

  it('keeps added articles until the order is placed', () => {
    const currencies = {
      multi_currency: true,
      default: 'EUR',
      allowed: ['EUR', 'GBP']
    };
    mountArticlesPage(document.createElement('div'), config, currencies);
    searching.mock.calls[0][0].onOrder(article());
    const first = ordering.mock.calls[0][0];
    first.onAdd({ id: '1' });
    first.onAdd({ id: '2' });

    const search = searching.mock.calls[searching.mock.calls.length - 1][0];
    expect(search.cart).toHaveLength(2);
    expect(search.currencies).toEqual([]);

    search.onCheckout();
    const checkout = ordering.mock.calls[1][0];
    expect(checkout.article).toBeUndefined();
    checkout.onRemove('1');
    expect(checkout.cart).toEqual([{ id: '2' }]);
    checkout.onPlaced('tok');
    expect(checkout.cart).toEqual([]);
  });
});
