import { fetchArticles, fetchQuote } from '../../../_lib/articles';
import { createSearchView } from '../searchView';
import type { CartLine } from '../../../_lib/article_cart';
import {
  article,
  change,
  config,
  deferred,
  flush,
  quote
} from '../../../__mocks__/articleFixtures';

jest.mock('../../../_lib/articles', () => ({
  ...jest.requireActual('../../../_lib/articles'),
  fetchArticles: jest.fn(),
  fetchQuote: jest.fn()
}));

const list = fetchArticles as jest.Mock;
const price = fetchQuote as jest.Mock;
const choice = { date: '2026-07-10', time: '10:00', minutes: 120, quantity: 1 };

function create(isActive = () => true, currencies: string[] = []) {
  const onChoice = jest.fn();
  const onOrder = jest.fn();
  const view = createSearchView({
    config,
    isActive,
    choice: { ...choice, currency: currencies[0] },
    currencies,
    onChoice,
    onOrder,
    cart: [],
    onCheckout: jest.fn()
  });
  const $ = <T extends Element = HTMLElement>(selector: string) =>
    view.querySelector(selector) as T;
  const cards = () => view.querySelectorAll('.bu-article-card');
  return { view, $, cards, onChoice, onOrder };
}

describe('article search view', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    list.mockResolvedValue([
      article(),
      article({
        code: 'bbq',
        name: 'BBQ',
        article_type: 'sellable',
        category: null,
        image_url: null,
        deposit_amount: null
      }),
      article({ code: 'linen', name: 'Linen', requires_house_booking: true }),
      article({ code: 'bike', name: 'Bike', category: { name: 'Land' } }),
      article({ code: 'sup', name: 'Sup' })
    ]);
    price.mockImplementation((_config, code: string) => {
      if (code === 'bbq') {
        return Promise.resolve(quote({ remaining: null }));
      }
      if (code === 'bike') {
        return Promise.resolve(
          quote({ available: false, priced: false, sub_total: null })
        );
      }
      if (code === 'sup') return Promise.reject(new Error('nope'));
      return Promise.resolve(quote());
    });
  });

  it('announces a deposit only for a rental', async () => {
    list.mockResolvedValue([
      article(),
      article({ code: 'tour', article_type: 'service' })
    ]);
    const { cards } = create();
    await flush();

    expect(cards()[0].textContent).toContain('Deposit €50.00 per item');
    expect(cards()[1].textContent).not.toContain('Deposit');
  });

  it('shows every article with its availability', async () => {
    const { cards, onOrder } = create();
    await flush();

    const badges = [...cards()].map(
      (card) => card.querySelector('.bu-article-badge')!.textContent
    );
    expect(badges).toEqual([
      '3 free',
      'Available',
      'Staying guests',
      'Not available at this time',
      'Not available at this time'
    ]);
    const buttons = [...cards()].map((card) => card.querySelector('button')!);
    expect(buttons[2].textContent).toBe('Add while booking your stay');
    expect(buttons[3].disabled).toBe(true);
    buttons[0].click();
    expect(onOrder).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'boat' })
    );
    // Sellable articles are quoted without a period.
    expect(price.mock.calls[1][3]).toBeUndefined();
  });

  it('filters on category and availability, with removable pills', async () => {
    const { $, cards } = create();
    await flush();

    change($('[name=category]'), 'Land');
    expect(cards()).toHaveLength(1);
    const only = $<HTMLInputElement>('[name=only]');
    only.checked = true;
    change(only);
    expect(cards()).toHaveLength(0);
    expect($('.bu-article-grid').textContent).toContain('No articles found');

    $<HTMLButtonElement>('.bu-pill').click();
    $<HTMLButtonElement>('.bu-pill').click();
    expect(cards()).toHaveLength(5);
    expect(only.checked).toBe(false);
    expect($<HTMLSelectElement>('[name=category]').value).toBe('');
  });

  it('restores the result filters from an earlier visit', async () => {
    const view = createSearchView({
      config,
      isActive: () => true,
      choice: { ...choice, category: 'Land', onlyAvailable: true },
      currencies: [],
      onChoice: jest.fn(),
      onOrder: jest.fn(),
      cart: [],
      onCheckout: jest.fn()
    });
    await flush();
    expect(
      view.querySelector<HTMLSelectElement>('[name=category]')!.value
    ).toBe('Land');
    expect(view.querySelector<HTMLInputElement>('[name=only]')!.checked).toBe(
      true
    );
    expect(view.querySelectorAll('.bu-pill')).toHaveLength(2);
  });

  it('leaves whole-stay articles out', async () => {
    list.mockResolvedValue([
      article(),
      article({ code: 'cot', name: 'Cot', booked_per_stay: true })
    ]);
    const { cards } = create();
    await flush();
    expect(cards()).toHaveLength(1);
    expect(price).toHaveBeenCalledTimes(1);
  });

  it('opens an article whose durations the search does not offer', async () => {
    list.mockResolvedValue([article({ max_duration_minutes: 60 })]);
    price.mockResolvedValue(quote({ available: false }));
    const { $, onOrder } = create();
    await flush();
    expect($('.bu-article-badge').textContent).toBe('Other durations');
    $<HTMLButtonElement>('.bu-article-order').click();
    expect(onOrder).toHaveBeenCalled();
  });

  it('keeps keyboard focus in the open filter sheet', () => {
    const { view, $ } = create();
    document.body.append(view);
    const fab = $<HTMLButtonElement>('.bu-article-fab');
    const date = $<HTMLInputElement>('[name=date]');
    const apply = $<HTMLButtonElement>('.bu-article-apply');
    const tab = (shiftKey = false) => {
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        bubbles: true,
        cancelable: true
      });
      document.activeElement!.dispatchEvent(event);
      return event.defaultPrevented;
    };

    date.focus();
    expect(tab(true)).toBe(false); // closed: the page tabs as usual
    fab.click();
    expect(document.activeElement).toBe(date);
    expect(tab()).toBe(false);
    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(apply);
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(date);
    apply.click();
    expect(document.activeElement).toBe(fab);
    view.remove();
  });

  it('searches again when the period or quantity changes', async () => {
    const { $, onChoice } = create();
    await flush();

    change($('[name=quantity]'), '2');
    change($('[name=time]'), '11:00');
    change($('[name=date]'), '2026-07-11');
    change($('[name=date]'), '');
    await flush();

    expect(onChoice).toHaveBeenLastCalledWith({
      category: '',
      onlyAvailable: false,
      date: '2026-07-11',
      time: '11:00',
      minutes: 120,
      quantity: 2
    });
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('opens and closes the filter sheet and ignores submit', () => {
    const { $ } = create();
    const fab = $<HTMLButtonElement>('.bu-article-fab');
    const sheet = $('form');
    const backdrop = $<HTMLDivElement>('.bu-article-backdrop');
    const isOpen = () => sheet.classList.contains('bu-open');
    const key = (name: string) =>
      sheet.dispatchEvent(new KeyboardEvent('keydown', { key: name }));

    fab.click();
    expect(isOpen()).toBe(true);
    expect(backdrop.hidden).toBe(false);
    expect(fab.getAttribute('aria-expanded')).toBe('true');
    $<HTMLButtonElement>('.bu-article-apply').click();
    expect(isOpen()).toBe(false);
    fab.click();
    backdrop.click();
    expect(isOpen()).toBe(false);
    fab.click();
    key('a');
    expect(isOpen()).toBe(true);
    key('Escape');
    expect(isOpen()).toBe(false);

    const event = new Event('submit', { cancelable: true });
    sheet.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('quotes in the chosen currency', async () => {
    const { $, onChoice } = create(() => true, ['EUR', 'GBP']);
    await flush();
    expect(price.mock.calls[0][4]).toBe('EUR');

    change($('[name=currency]'), 'GBP');
    await flush();
    expect(onChoice).toHaveBeenLastCalledWith(
      expect.objectContaining({ currency: 'GBP' })
    );
    expect(price.mock.calls[price.mock.calls.length - 1][4]).toBe('GBP');
  });

  it('shows an error when the list cannot be loaded', async () => {
    list.mockRejectedValue(new Error('x'));
    const { $ } = create();
    await flush();
    expect($('[role=alert]')).not.toBeNull();
  });

  it('drops answers after the view is gone', async () => {
    const ok = create(() => false);
    await flush();
    expect(ok.cards()).toHaveLength(0);

    list.mockRejectedValue(new Error('x'));
    const failed = create(() => false);
    await flush();
    expect(failed.$('[role=alert]')).toBeNull();
  });

  it('ignores a failure of a superseded search', async () => {
    const first = deferred<never>();
    list.mockReturnValueOnce(first.promise);
    const { $, cards } = create();
    change($('[name=quantity]'), '2');
    await flush();
    first.reject(new Error('late'));
    await flush();
    expect(cards()).toHaveLength(5);
  });

  it('offers checkout once something is in the order', () => {
    const onCheckout = jest.fn();
    const view = createSearchView({
      config,
      isActive: () => true,
      choice,
      currencies: [],
      onChoice: jest.fn(),
      onOrder: jest.fn(),
      cart: [{ dueOnline: 60, dueOnSite: 0, currency: 'EUR' } as CartLine],
      onCheckout
    });
    const basket = view.querySelector('.bu-article-cart')!;
    expect(basket.textContent).toContain('1 in your order · €60.00');
    basket.querySelector('button')!.click();
    expect(onCheckout).toHaveBeenCalled();
  });
});
