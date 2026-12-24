import {
  fetchFreeWindows,
  fetchQuote,
  type Article
} from '../../../_lib/articles';
import { createExtrasView } from '../extrasView';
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
  fetchFreeWindows: jest.fn(),
  fetchQuote: jest.fn()
}));

const free = fetchFreeWindows as jest.Mock;
const price = fetchQuote as jest.Mock;

const boat = article({ time_zone: 'UTC', deposit_amount: '50' });
const tour = article({
  code: 'tour',
  name: 'Tour',
  article_type: 'service',
  min_duration_minutes: 60,
  max_duration_minutes: 60,
  category: { name: 'Fun' },
  image_url: null,
  deposit_amount: null,
  max_quantity_per_order: null,
  time_zone: 'UTC'
});
const wood = article({
  code: 'wood',
  name: 'Firewood',
  article_type: 'sellable',
  category: { name: 'Shop' },
  short_description: null,
  deposit_amount: null
});
const bike = article({ code: 'bike', name: 'Bike', time_zone: 'UTC' });

const windowsFor = (date: string) => [
  { starts_at: `${date}T09:00:00Z`, ends_at: `${date}T13:00:00Z` }
];

function create(articles: Article[] = [boat, tour, wood, bike]) {
  const onChange = jest.fn();
  const view = createExtrasView({
    config,
    objectCode: 'NL1',
    articles,
    currency: 'EUR',
    onChange
  });
  document.body.replaceChildren(view.element);
  view.setStay('2026-07-10', '2026-07-12');
  const $ = <T extends Element = HTMLElement>(selector: string) =>
    view.element.querySelector(selector) as T;
  const item = (code: string) => $(`[data-code="${code}"]`);
  const codes = () =>
    Array.from(view.element.querySelectorAll('.bu-extra-item')).map(
      (node) => (node as HTMLElement).dataset.code
    );
  const click = (root: Element, text: string) =>
    Array.from(root.querySelectorAll('button'))
      .find(
        (node) =>
          node.textContent === text || node.getAttribute('aria-label') === text
      )!
      .click();
  const lines = () => onChange.mock.calls[onChange.mock.calls.length - 1][0];
  const incomplete = () =>
    onChange.mock.calls[onChange.mock.calls.length - 1][1];
  const selects = () => view.element.querySelectorAll('select');
  return {
    view,
    $,
    item,
    codes,
    click,
    lines,
    incomplete,
    selects,
    onChange
  };
}

describe('extras section of the booking form', () => {
  beforeAll(() => {
    // jsdom has no CSS.escape.
    Object.assign(globalThis, {
      CSS: {
        escape: (value: string) => value.replace(/["\\]/g, '\\$&')
      }
    });
  });

  beforeEach(() => {
    jest.resetAllMocks();
    free.mockImplementation((_c, _code, date: string) =>
      Promise.resolve(windowsFor(date))
    );
    price.mockResolvedValue(quote());
  });

  it('shows three articles first and no search with only a few', () => {
    const many = create();
    expect(many.codes()).toEqual(['boat', 'tour', 'wood']);
    many.click(many.view.element, 'Show all 4 extras');
    expect(many.codes()).toHaveLength(4);

    const few = create([boat]);
    expect(few.$('input[type=search]')).toBeNull();
    expect(few.codes()).toEqual(['boat']);
  });

  it('adds a rental for a day of the stay and can change it', async () => {
    const { item, click, lines, incomplete, codes } = create();
    click(item('boat'), 'Add');
    expect(incomplete()).toEqual(['boat']);
    await flush();

    expect(lines()).toEqual([
      {
        code: 'boat',
        quantity: 1,
        starts_at: '2026-07-10T09:00:00.000Z',
        duration_minutes: 60
      }
    ]);
    expect(item('boat').textContent).toContain('Return:');
    expect(item('boat').textContent).toContain('€25.00');
    expect(item('boat').textContent).toContain('A deposit of €50.00');
    expect(free.mock.calls[0][4]).toBe('NL1');
    expect(price.mock.calls[0][5]).toBe('NL1');

    const press = async (selector: string, index: number) => {
      (
        item('boat').querySelectorAll(selector)[index] as HTMLButtonElement
      ).click();
      await flush();
    };
    await press('.bu-extra-day button', 1);
    await press('.bu-extra-duration button', 1);
    await press('.bu-extra-time button', 2);
    click(item('boat'), 'One more');
    await flush();
    expect(lines()[0]).toMatchObject({
      quantity: 2,
      duration_minutes: 120,
      starts_at: '2026-07-11T11:00:00.000Z'
    });
    const calls = price.mock.calls.length;
    click(item('boat'), 'One more'); // at the maximum
    expect(price.mock.calls.length).toBe(calls);
    click(item('boat'), 'One fewer');
    await flush();
    expect(codes()[0]).toBe('boat');

    click(item('boat'), 'Remove');
    expect(lines()).toEqual([]);
  });

  it('words services and products differently', async () => {
    price.mockResolvedValue(quote({ remaining: 2 }));
    const { item, click, lines } = create();
    click(item('tour'), 'Add');
    click(item('wood'), 'Add');
    await flush();

    expect(item('tour').textContent).toContain('Persons');
    expect(item('tour').textContent).toContain('Ends:');
    expect(item('tour').querySelector('.bu-extra-duration')).toBeNull();
    expect(item('wood').textContent).toContain('Only 2 left');
    expect(item('wood').querySelector('.bu-extra-day')).toBeNull();
    expect(lines()[1]).toEqual({ code: 'wood', quantity: 1 });
    click(item('tour'), 'One more');
    await flush();
    expect(lines()[0].quantity).toBe(2);
  });

  it('explains why an added article cannot be booked', async () => {
    const { item, click, incomplete } = create();
    free.mockResolvedValueOnce([]);
    click(item('boat'), 'Add');
    await flush();
    expect(item('boat').textContent).toContain('No times available');

    price.mockResolvedValueOnce(quote({ available: false }));
    click(item('wood'), 'Add');
    await flush();
    expect(item('wood').textContent).toContain('Not available');

    free.mockRejectedValueOnce(new Error('x'));
    click(item('tour'), 'Add');
    await flush();
    expect(item('tour').textContent).toContain('something went wrong');
    expect(incomplete()).toEqual(['boat', 'tour', 'wood']);
  });

  it('never offers a time that ends after departure', async () => {
    free.mockResolvedValue([
      { starts_at: '2026-07-12T23:00:00Z', ends_at: '2026-07-13T02:00:00Z' }
    ]);
    const { item, click, incomplete } = create();
    click(item('boat'), 'Add');
    await flush();
    expect(incomplete()).toEqual(['boat']);
  });

  it('ignores answers for a removed or changed article', async () => {
    const windows = deferred<unknown>();
    const failure = deferred<unknown>();
    const answer = deferred<unknown>();
    free.mockReturnValueOnce(windows.promise);
    free.mockReturnValueOnce(failure.promise);
    price.mockReturnValueOnce(answer.promise);
    const { item, click, lines } = create();
    click(item('boat'), 'Add');
    click(item('tour'), 'Add');
    click(item('wood'), 'Add');
    click(item('boat'), 'Remove');
    click(item('tour'), 'Remove');
    click(item('wood'), 'Remove');
    windows.resolve([]);
    failure.reject(new Error('late'));
    answer.resolve(quote());
    await flush();
    expect(lines()).toEqual([]);
  });

  it('searches by text, type and category', async () => {
    const { $, item, click, codes, view } = create();
    const search = $<HTMLInputElement>('input[type=search]');
    search.value = 'fire';
    search.dispatchEvent(new Event('input'));
    expect(codes()).toEqual(['wood']);
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    expect(view.element.textContent).toContain('No articles found');
    click(view.element, 'Clear filters');

    click(view.element, 'Services');
    expect(codes()).toEqual(['tour']);
    expect((document.activeElement as HTMLElement).textContent).not.toBeNull();
    click(view.element, 'Everything');
    click(view.element, 'Shop');
    expect(codes()).toEqual(['wood']);
    click(view.element, 'All categories');

    click(item('boat'), 'Add');
    await flush();
    click(view.element, 'Products');
    expect(codes()).toEqual(['boat', 'wood']);
  });

  it('keeps focus on a control across redraws', async () => {
    const { view } = create();
    const chip = Array.from(view.element.querySelectorAll('button')).find(
      (node) => node.textContent === 'Services'
    )!;
    chip.focus();
    chip.click();
    expect(document.activeElement!.textContent).toBe('Services');
  });

  it('shows availability on the chosen day and time', async () => {
    free.mockImplementation((_c, code: string, date: string) => {
      if (code === 'boat') return Promise.resolve([]);
      if (code === 'bike') return Promise.reject(new Error('x'));
      return Promise.resolve(windowsFor(date));
    });
    const { selects, item, codes, view, click } = create();
    const [day, time] = selects();
    expect(time.disabled).toBe(true);
    change(day, '2026-07-11');
    await flush();
    expect(item('boat').textContent).toContain('Not free on');
    expect(item('boat').querySelector('button')).toBeNull();
    expect(item('tour').textContent).toContain('Free on');
    expect(item('bike').textContent).not.toContain('ree on');
    expect(codes()[codes().length - 1]).toBe('boat');

    change(time, '15:00');
    expect(item('tour').textContent).toContain('Not free on');
    change(time, '10:00');
    click(item('tour'), 'Add');
    await flush();
    expect(
      item('tour').querySelector('[aria-pressed=true][data-value*="T10:00"]')
    ).not.toBeNull();

    click(view.element, 'Clear filters');
    expect(time.disabled).toBe(true);
  });

  it('drops articles that fall outside new dates and rechecks the rest', async () => {
    const { view, item, click, lines, selects } = create();
    click(item('boat'), 'Add');
    click(item('wood'), 'Add');
    change(selects()[0], '2026-07-11');
    await flush();

    view.setStay('2026-08-01', '2026-08-02');
    await flush();
    expect(view.element.textContent).toContain('Boat fell outside');
    expect(lines()).toEqual([{ code: 'wood', quantity: 1 }]);
    expect(selects()[0].value).toBe('');
  });

  it('points at refused articles and rechecks them', async () => {
    const { view, item, click, lines } = create();
    click(item('boat'), 'Add');
    await flush();
    const calls = price.mock.calls.length;
    view.refuse(['boat', 'bike']);
    await flush();
    expect(view.element.textContent).toContain('has not been made');
    expect(price.mock.calls.length).toBe(calls + 1);
    click(view.element.querySelector('.bu-extras-notice')!, 'Remove');
    expect(lines()).toEqual([]);
  });

  it('scrolls to a refusal and copes with a missing category', () => {
    const { view } = create([article({ category: null })]);
    view.element.scrollIntoView = jest.fn();
    view.refuse([]);
    expect(view.element.scrollIntoView).toHaveBeenCalled();
  });

  it('never swaps a chosen time for another one', async () => {
    const { view, item, click, incomplete, lines } = create();
    click(item('boat'), 'Add');
    await flush();

    free.mockResolvedValue([
      { starts_at: '2026-07-10T11:00:00Z', ends_at: '2026-07-10T13:00:00Z' }
    ]);
    view.refuse(['boat']);
    await flush();
    expect(incomplete()).toEqual(['boat']);
    expect(item('boat').textContent).toContain('no longer available');
    expect(item('boat').textContent).not.toContain('Return:');
    click(item('boat'), 'One more');
    await flush();
    expect(incomplete()).toEqual(['boat']);

    click(item('boat'), '11:00');
    await flush();
    expect(lines()[0].starts_at).toBe('2026-07-10T11:00:00.000Z');
  });

  it('stays silent once disposed', async () => {
    const answer = deferred<unknown>();
    price.mockReturnValueOnce(answer.promise);
    const { view, item, click, onChange } = create();
    click(item('wood'), 'Add');
    view.dispose();
    const calls = onChange.mock.calls.length;
    answer.resolve(quote());
    await flush();
    expect(onChange.mock.calls.length).toBe(calls);
  });

  it('keeps the page behind the open panel out of reach', () => {
    const { view, click, $ } = create();
    const outside = document.createElement('button');
    const alreadyInert = document.createElement('div');
    alreadyInert.setAttribute('inert', '');
    document.body.append(outside, alreadyInert);

    click(view.element, 'Search extras');
    click(view.element, 'Search extras');
    expect(view.element.getAttribute('role')).toBe('dialog');
    expect(outside.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe($('input[type=search]'));

    window.dispatchEvent(new Event('resize'));
    expect(view.element.classList.contains('bu-open')).toBe(true);
    $<HTMLElement>('.bu-extras-done').style.display = 'none';
    window.dispatchEvent(new Event('resize'));
    expect(view.element.hasAttribute('role')).toBe(false);
    expect(outside.hasAttribute('inert')).toBe(false);
    expect(alreadyInert.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe($('.bu-extras-browse'));

    click(view.element, 'Search extras');
    view.dispose();
    expect(outside.hasAttribute('inert')).toBe(false);
  });

  it('opens the phone search panel and keeps Enter from booking', () => {
    const { view, $, click } = create();
    const open = () => view.element.classList.contains('bu-open');
    const key = (node: Element, name: string) => {
      const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true
      });
      node.dispatchEvent(event);
      return event.defaultPrevented;
    };
    click(view.element, 'Search extras');
    expect(open()).toBe(true);
    click(view.element, 'Done');
    expect(open()).toBe(false);
    click(view.element, 'Search extras');
    expect(key($('input[type=search]'), 'Enter')).toBe(true);
    expect(key(view.element, 'Enter')).toBe(false);
    key(view.element, 'Escape');
    expect(open()).toBe(false);
  });

  describe('whole-stay articles', () => {
    const cot = article({
      code: 'cot',
      name: 'Baby cot',
      booked_per_stay: true,
      stay_price_basis: 'per_stay',
      deposit_amount: null
    });
    const linen = article({
      code: 'linen',
      name: 'Bed linen',
      article_type: 'service',
      booked_per_stay: true,
      stay_price_basis: 'per_night',
      deposit_amount: null,
      max_quantity_per_order: 4
    });

    it('asks only for a quantity and quotes the whole stay', async () => {
      price.mockResolvedValue(quote({ unit_price: '15', sub_total: '15' }));
      const { item, click, lines, incomplete } = create([cot, boat]);
      expect(item('cot').textContent).toContain('Per stay');
      expect(item('boat').querySelector('.bu-extra-basis')).toBeNull();

      click(item('cot'), 'Add');
      expect(incomplete()).toEqual(['cot']);
      await flush();

      expect(free).not.toHaveBeenCalled();
      expect(price).toHaveBeenLastCalledWith(
        config,
        'cot',
        1,
        undefined,
        'EUR',
        'NL1',
        { arrival_date: '2026-07-10', departure_date: '2026-07-12' }
      );
      ['.bu-extra-day', '.bu-extra-duration', '.bu-extra-time'].forEach(
        (selector) => expect(item('cot').querySelector(selector)).toBeNull()
      );
      expect(item('cot').textContent).toContain('For your whole stay');
      expect(lines()).toEqual([{ code: 'cot', quantity: 1 }]);
      expect(incomplete()).toEqual([]);
    });

    it('shows the nights times the nightly amount for a per-night article', async () => {
      price.mockImplementation(
        (_c, _code, quantity: number, _w, _cur, _o, stay) => {
          const nights =
            (Date.parse(stay.departure_date) - Date.parse(stay.arrival_date)) /
            86_400_000;
          return Promise.resolve(
            quote({
              unit_price: String(10 * nights),
              sub_total: String(10 * nights * quantity)
            })
          );
        }
      );
      const { view, item, click, lines } = create([linen]);
      expect(item('linen').textContent).toContain('Per night');
      view.setStay('2026-07-10', '2026-07-17');
      click(item('linen'), 'Add');
      await flush();
      expect(item('linen').textContent).toContain('7 nights × €10.00');
      expect(item('linen').textContent).toContain('€70.00');

      click(item('linen'), 'One more');
      await flush();
      expect(item('linen').textContent).toContain('7 nights × €10.00');
      expect(item('linen').textContent).toContain('€140.00');
      expect(lines()).toEqual([{ code: 'linen', quantity: 2 }]);
    });

    it('shares the total out when the quote has no unit price', async () => {
      price.mockResolvedValue(quote({ sub_total: '40', remaining: 8 }));
      const { item, click } = create([linen]);
      click(item('linen'), 'Add');
      await flush();
      // Two nights, one unit.
      expect(item('linen').textContent).toContain('2 nights × €20.00');
    });

    it('says so when it is not free for every night', async () => {
      price.mockResolvedValue(quote({ available: false, remaining: 0 }));
      const { item, click, lines, incomplete } = create([cot]);
      click(item('cot'), 'Add');
      await flush();
      expect(item('cot').textContent).toContain(
        'Not available for all nights of your stay'
      );
      expect(item('cot').textContent).not.toContain('Only 0 left');
      expect(lines()).toEqual([]);
      expect(incomplete()).toEqual(['cot']);

      price.mockResolvedValue(quote({ priced: false }));
      click(item('cot'), 'One more');
      await flush();
      expect(item('cot').textContent).toContain('Not available');
      expect(item('cot').textContent).not.toContain('all nights');
    });

    it('requotes instead of dropping it when the stay changes', async () => {
      const { view, item, click, lines } = create([cot]);
      click(item('cot'), 'Add');
      await flush();
      price.mockClear();

      view.setStay('2026-08-01', '2026-08-08');
      await flush();
      expect(item('cot')).not.toBeNull();
      expect(view.element.textContent).not.toContain('was removed');
      expect(price).toHaveBeenLastCalledWith(
        config,
        'cot',
        1,
        undefined,
        'EUR',
        'NL1',
        { arrival_date: '2026-08-01', departure_date: '2026-08-08' }
      );
      expect(lines()).toEqual([{ code: 'cot', quantity: 1 }]);
    });
  });
});
