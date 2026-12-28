import {
  fetchFreeWindows,
  fetchQuote,
  type Article
} from '../../../_lib/articles';
import { createExtrasMemory, createExtrasView } from '../extrasView';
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

  it('words the deposit of a pay-on-site article as paid there', async () => {
    price.mockResolvedValue(
      quote({ deposit_total: '50', pay_on_site: true, due_online: '0' })
    );
    const { item, click } = create();
    click(item('boat'), 'Add');
    await flush();

    expect(item('boat').textContent).toContain('To pay on site');
    expect(item('boat').textContent).toContain(
      'A deposit of €50.00 is paid on'
    );
  });

  it('adds a rental for a day of the stay and can change it', async () => {
    price.mockResolvedValue(quote({ deposit_total: '50' }));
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
    expect(view.element.textContent).toContain('Boat (Fri 10 Jul');
    expect(lines()).toEqual([{ code: 'wood', quantity: 1 }]);
    expect(selects()[0].value).toBe('');
  });

  it('points at refused articles and rechecks them', async () => {
    const { view, item, click, lines } = create();
    click(item('boat'), 'Add');
    await flush();
    const calls = price.mock.calls.length;
    view.refuse([{ code: 'boat' }, { code: 'bike' }, { code: 'gone' }]);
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
    view.refuse([{ code: 'boat' }]);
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

  describe('several lines of one rental', () => {
    const ANOTHER = '+ Add another time';
    const rows = (node: Element) =>
      Array.from(node.querySelectorAll('.bu-extra-line'));
    const times = (node: Element) =>
      Array.from(node.querySelectorAll('.bu-extra-time button')).map(
        (button) => button.textContent
      );
    const note = (node: Element) =>
      node.querySelector('.bu-extra-note')?.textContent;

    /** Two hours on the first day, added twice; both boats are free. */
    async function twice(values: Partial<Article> = {}, more: Article[] = []) {
      price.mockResolvedValue(quote({ remaining: 2 }));
      const section = create([
        article({ time_zone: 'UTC', min_duration_minutes: 120, ...values }),
        ...more
      ]);
      section.click(section.item('boat'), 'Add');
      await flush();
      section.click(section.item('boat'), ANOTHER);
      await flush();
      return section;
    }

    const press = async (
      section: { item: (code: string) => Element },
      selector: string,
      text: string
    ) => {
      Array.from(
        section.item('boat').querySelectorAll<HTMLButtonElement>(selector)
      )
        .find((button) => button.textContent === text)!
        .click();
      await flush();
    };

    it('books two days side by side and removes one of them', async () => {
      const section = await twice();
      const { item, lines, click } = section;
      expect(lines()).toEqual([
        {
          code: 'boat',
          quantity: 1,
          starts_at: '2026-07-10T09:00:00.000Z',
          duration_minutes: 120
        },
        {
          code: 'boat',
          quantity: 1,
          starts_at: '2026-07-11T09:00:00.000Z',
          duration_minutes: 120
        }
      ]);
      expect(item('boat').textContent).toContain('2 times added');
      expect(rows(item('boat'))).toHaveLength(2);
      expect(rows(item('boat'))[0].textContent).toContain('Fri 10 Jul');
      expect(rows(item('boat'))[0].textContent).toContain('€25.00');
      expect(
        rows(item('boat'))[0].querySelector('.bu-extra-config')
      ).toBeNull();

      click(rows(item('boat'))[0], 'Change');
      expect(
        rows(item('boat'))[0].querySelector('.bu-extra-config')
      ).not.toBeNull();
      click(rows(item('boat'))[0], 'Close');
      expect(item('boat').querySelector('.bu-extra-config')).toBeNull();

      rows(item('boat'))[0]
        .querySelector<HTMLButtonElement>('[aria-label^="Remove"]')!
        .click();
      expect(lines()).toHaveLength(1);
      expect(lines()[0].starts_at).toBe('2026-07-11T09:00:00.000Z');
      expect(rows(item('boat'))).toHaveLength(0);
    });

    it('leaves out times that the other lines take up', async () => {
      // Two units free: one fits next to the other line, two do not.
      free.mockImplementation((_c, _code, date: string, quantity: number) =>
        Promise.resolve(
          quantity > 1
            ? [
                {
                  starts_at: `${date}T11:00:00Z`,
                  ends_at: `${date}T13:00:00Z`
                }
              ]
            : windowsFor(date)
        )
      );
      const section = await twice();
      const { item } = section;
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');

      expect(times(item('boat'))).toEqual(['11:00']);
      expect(note(item('boat'))).toContain('Some times are not shown');
      expect(free.mock.calls.some((call) => call[3] === 2)).toBe(true);
    });

    it('lets the quote decide above the maximum per order', async () => {
      const section = await twice({ max_quantity_per_order: 1 });
      const { item, lines } = section;
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');

      expect(free.mock.calls.every((call) => call[3] === 1)).toBe(true);
      expect(times(item('boat'))).toContain('09:00');
      expect(lines()).toHaveLength(2);
    });

    it('holds back the later line when the units run out', async () => {
      const section = await twice();
      const { item, lines, incomplete, click } = section;
      price.mockResolvedValue(quote({ remaining: 1 }));
      free.mockImplementation((_c, _code, date: string, quantity: number) =>
        quantity > 1
          ? Promise.reject(new Error('x'))
          : Promise.resolve(windowsFor(date))
      );
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');
      await press(section, '.bu-extra-time button', '09:00');

      expect(lines()).toHaveLength(1);
      expect(incomplete()).toEqual(['boat']);
      expect(rows(item('boat'))[1].textContent).toContain(
        'You already have 1 of these'
      );
      const calls = price.mock.calls.length;
      click(rows(item('boat'))[1], 'One more');
      expect(price.mock.calls.length).toBe(calls);
    });

    it('tells how many are taken at the same time', async () => {
      free.mockImplementation((_c, _code, date: string) =>
        Promise.resolve(windowsFor(date))
      );
      const section = await twice();
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');

      expect(note(section.item('boat'))).toBe(
        'You already have 1 of these at this time.'
      );
    });

    it('marks the refused line without sending it again', async () => {
      const { view, item, lines, incomplete, click } = await twice();
      view.refuse([{ code: 'boat', line: lines()[1] }]);
      await flush();

      expect(lines()).toHaveLength(1);
      expect(lines()[0].starts_at).toBe('2026-07-10T09:00:00.000Z');
      expect(incomplete()).toEqual(['boat']);
      expect(rows(item('boat'))[1].textContent).toContain('Not available');
      const notice = view.element.querySelector('.bu-extras-notice')!;
      expect(notice.textContent).toContain('Boat (Sat 11 Jul, 09:00');

      // Changing any line of the article gives it another chance.
      click(rows(item('boat'))[1], 'One more');
      await flush();
      expect(lines()).toHaveLength(2);
      expect(notice.textContent).toBe('');

      view.refuse([{ code: 'boat', line: lines()[0] }]);
      await flush();
      click(view.element.querySelector('.bu-extras-notice')!, 'Remove');
      expect(lines()).toHaveLength(1);
      expect(lines()[0].quantity).toBe(2);
    });

    const READY = 'Your extras are ready. You can book now.';
    const noticeOf = (view: { element: HTMLElement }) =>
      view.element.querySelector('.bu-extras-notice')!;

    it('holds back every line when the API does not say which', async () => {
      const { view, lines, incomplete } = await twice();
      const calls = price.mock.calls.length;
      view.refusePrice([{ code: 'boat' }]);
      await flush();

      // Sending them again would only have the price refused again.
      expect(lines()).toEqual([]);
      expect(incomplete()).toEqual(['boat', 'boat']);
      view.refusePrice([{ code: 'boat' }]);
      await flush();
      expect(price.mock.calls.length).toBe(calls + 2);
    });

    it('does not speak of a booking when only the price was refused', async () => {
      const { view, lines } = await twice();
      view.element.scrollIntoView = jest.fn();
      const [first, second] = lines();
      view.refusePrice([{ code: 'boat', line: second }]);
      await flush();

      expect(lines()).toEqual([first]);
      expect(view.element.scrollIntoView).not.toHaveBeenCalled();
      expect(noticeOf(view).textContent).toContain('Boat (Sat 11 Jul, 09:00');
      expect(noticeOf(view).textContent).not.toContain('has not been made');
    });

    it('leaves the other lines alone when the refused one is gone', async () => {
      const { view, item, lines } = await twice();
      const [first] = lines();
      rows(item('boat'))[0]
        .querySelector<HTMLButtonElement>('[aria-label^="Remove"]')!
        .click();
      view.refuse([{ code: 'boat', line: first }]);
      await flush();

      expect(lines()).toHaveLength(1);
      expect(noticeOf(view).textContent).toBe(
        'Your booking has not been made yet'
      );
    });

    it('points only at the incomplete line', async () => {
      const section = await twice();
      const { view, lines, click } = section;
      price.mockResolvedValue(quote({ available: false }));
      await press(section, '.bu-extra-day button', 'Sun 12 Jul');
      view.showIncomplete();
      await flush();

      expect(noticeOf(view).querySelectorAll('p')).toHaveLength(1);
      expect(noticeOf(view).textContent).toContain('Boat (Sun 12 Jul, 09:00');
      click(noticeOf(view), 'Remove');
      expect(lines()).toHaveLength(1);
      expect(lines()[0].starts_at).toBe('2026-07-10T09:00:00.000Z');
    });

    /** One boat with one time a day, asked for twice on the first day. */
    async function waiting(more: Article[] = []) {
      free.mockImplementation((_c, _code, date: string, quantity: number) =>
        Promise.resolve(
          quantity > 1
            ? []
            : [{ starts_at: `${date}T09:00:00Z`, ends_at: `${date}T11:00:00Z` }]
        )
      );
      const section = await twice({}, more);
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');
      expect(section.lines()).toHaveLength(1);
      expect(rows(section.item('boat'))[1].textContent).toContain('No times');
      return section;
    }

    it('finds a time for a waiting line once another is removed', async () => {
      const { item, lines, incomplete } = await waiting();
      rows(item('boat'))[0]
        .querySelector<HTMLButtonElement>('[aria-label^="Remove"]')!
        .click();
      await flush();

      expect(incomplete()).toEqual([]);
      expect(lines()[0].starts_at).toBe('2026-07-10T09:00:00.000Z');
    });

    it('finds a time for a waiting line once another moves', async () => {
      const section = await waiting();
      section.click(rows(section.item('boat'))[0], 'Change');
      await press(section, '.bu-extra-day button', 'Sun 12 Jul');

      expect(
        section.lines().map((line: { starts_at: string }) => line.starts_at)
      ).toEqual(['2026-07-12T09:00:00.000Z', '2026-07-10T09:00:00.000Z']);
    });

    it('does not count a line that is unavailable itself', async () => {
      free.mockImplementation((_c, _code, date: string, quantity: number) =>
        Promise.resolve(quantity > 1 ? [] : windowsFor(date))
      );
      const section = await twice();
      price.mockResolvedValue(quote({ available: false }));
      section.view.recheck();
      await flush();
      price.mockResolvedValue(quote({ remaining: 1 }));
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');

      expect(section.lines()).toHaveLength(1);
      expect(section.lines()[0].starts_at).toBe('2026-07-10T09:00:00.000Z');
    });

    it('finds the refused line next to one without a time', async () => {
      const { view, lines, incomplete } = await waiting();
      view.refuse([{ code: 'boat', line: lines()[0] }]);
      await flush();

      expect(lines()).toEqual([]);
      expect(incomplete()).toEqual(['boat', 'boat']);
      expect(noticeOf(view).querySelectorAll('p')).toHaveLength(1);
      expect(noticeOf(view).textContent).toContain('Boat (Fri 10 Jul, 09:00');
    });

    it('names a refused product without a time', async () => {
      const { view, item, click, lines } = create();
      click(item('wood'), 'Add');
      await flush();
      view.refuse([{ code: 'wood', line: lines()[0] }]);
      expect(noticeOf(view).textContent).toContain('Firewood is not available');
    });

    /** One boat: with a line at 09:00 only 11:00 is left. */
    const oneBoat = () =>
      free.mockImplementation((_c, _code, date: string, quantity: number) =>
        Promise.resolve([
          {
            starts_at: `${date}T${quantity > 1 ? '11' : '09'}:00:00Z`,
            ends_at: `${date}T13:00:00Z`
          }
        ])
      );

    it('finds the refused one of two equal lines', async () => {
      const section = await twice();
      const { view, lines, item } = section;
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');
      const [first, second] = lines();
      expect(second).toEqual(first);

      view.refusePrice([{ code: 'boat', line: first }]);
      await flush();
      expect(lines()).toEqual([second]);
      expect(lines()[0]).toBe(second);
      expect(rows(item('boat'))[0].textContent).toContain('Not available');

      view.refusePrice([{ code: 'boat', line: second }]);
      await flush();
      expect(lines()).toEqual([]);
    });

    it('lets a line that is looking for a time start over', async () => {
      const section = create([
        article({ time_zone: 'UTC', min_duration_minutes: 120 }),
        wood
      ]);
      const { view, item, click, lines } = section;
      oneBoat();
      price.mockResolvedValue(quote({ remaining: 1 }));
      click(item('wood'), 'Add');
      click(item('boat'), 'Add');
      await flush();
      click(item('boat'), ANOTHER);
      await flush();
      const shared = deferred<unknown>();
      free.mockImplementationOnce((_c, _code, date: string) =>
        Promise.resolve(windowsFor(date))
      );
      free.mockReturnValueOnce(shared.promise);
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');

      // Asked again after the refusal, which takes a while as well.
      const again = deferred<unknown>();
      free.mockImplementation((_c, _code, date: string, quantity: number) =>
        quantity > 1 ? again.promise : Promise.resolve(windowsFor(date))
      );
      view.refusePrice([
        {
          code: 'wood',
          line: lines().find((line: { code: string }) => line.code === 'wood')
        }
      ]);
      shared.resolve([]);
      await flush();
      again.resolve([
        { starts_at: '2026-07-10T11:00:00Z', ends_at: '2026-07-10T13:00:00Z' }
      ]);
      await flush();
      expect(
        lines().map((line: { starts_at: string }) => line.starts_at)
      ).toEqual(['2026-07-10T09:00:00.000Z', '2026-07-10T11:00:00.000Z']);
    });

    it('keeps naming what is in the way of the booking', async () => {
      const { view, item, click, lines } = create();
      click(item('boat'), 'Add');
      click(item('wood'), 'Add');
      await flush();
      const [boatLine, woodLine] = lines();
      view.refuse([{ code: 'boat', line: boatLine }]);
      view.refusePrice([{ code: 'wood', line: woodLine }]);
      await flush();
      expect(noticeOf(view).textContent).toContain('has not been made');
      expect(noticeOf(view).textContent).toContain('Boat (Fri 10 Jul');
      expect(noticeOf(view).textContent).toContain('Firewood');

      // Solving one leaves the other.
      click(item('boat'), 'Remove');
      expect(noticeOf(view).textContent).toContain('has not been made');
      expect(noticeOf(view).textContent).not.toContain('Boat');
      expect(noticeOf(view).textContent).toContain('Firewood');
      click(item('wood'), 'Remove');
      expect(noticeOf(view).textContent).toBe('');
    });

    it('keeps the time of a line whose request failed', async () => {
      const section = await twice();
      const { view, lines } = section;
      oneBoat();
      price.mockRejectedValue(new Error('offline'));
      view.recheck();
      await flush();
      expect(lines()).toEqual([]);

      price.mockResolvedValue(quote({ remaining: 1 }));
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');
      expect(lines()[0].starts_at).toBe('2026-07-10T11:00:00.000Z');
      view.showIncomplete();
      await flush();
      expect(lines()).toHaveLength(2);
    });

    it('gives a waiting line the time of one that found none', async () => {
      const section = await waiting();
      const { item, lines, click } = section;
      const onFull = free.getMockImplementation()!;
      free.mockImplementation((_c, code, date: string, quantity: number) =>
        date === '2026-07-12'
          ? Promise.resolve([])
          : onFull(_c, code, date, quantity)
      );
      click(rows(item('boat'))[0], 'Change');
      await press(section, '.bu-extra-day button', 'Sun 12 Jul');

      expect(lines()).toHaveLength(1);
      expect(lines()[0].starts_at).toBe('2026-07-10T09:00:00.000Z');
    });

    it('does not call a line unavailable while it is loading', async () => {
      const { view, item, click, lines } = create();
      click(item('boat'), 'Add');
      view.showIncomplete();
      expect(noticeOf(view).textContent).toContain('has not been made');
      expect(noticeOf(view).textContent).toContain('Loading');
      expect(noticeOf(view).textContent).not.toContain('not available');

      await flush();
      expect(lines()).toHaveLength(1);
      expect(noticeOf(view).textContent).toBe(READY);
      expect(noticeOf(view).classList).toContain('bu-ready');
      click(item('boat'), 'One more');
      expect(noticeOf(view).textContent).toBe('');
      expect(noticeOf(view).classList).not.toContain('bu-ready');
    });

    it('names another extra that turns out to be in the way', async () => {
      const { view, item, click } = create();
      click(item('boat'), 'Add');
      view.showIncomplete();
      price.mockImplementation((_c, code) =>
        Promise.resolve(quote({ available: code === 'boat' }))
      );
      click(item('wood'), 'Add');
      await flush();
      expect(noticeOf(view).textContent).toContain('has not been made');
      expect(noticeOf(view).textContent).toContain('Firewood is not available');
      expect(noticeOf(view).textContent).not.toContain('Boat');
    });

    it('still finds a time for a waiting line when a refusal comes in between', async () => {
      const section = await waiting([wood]);
      const { view, item, click, lines, incomplete } = section;
      click(item('wood'), 'Add');
      await flush();
      const woodLine = lines().find(
        (line: { code: string }) => line.code === 'wood'
      );
      click(rows(item('boat'))[0], 'Change');
      click(item('boat').querySelector('.bu-extra-day')!, 'Sun 12 Jul');
      view.refusePrice([{ code: 'wood', line: woodLine }]);
      await flush();

      expect(incomplete()).toEqual(['wood']);
      expect(
        lines().map((line: { starts_at: string }) => line.starts_at)
      ).toEqual(['2026-07-12T09:00:00.000Z', '2026-07-10T09:00:00.000Z']);
    });

    it('names the article when an unnamed line was changed', async () => {
      const { view, item, click, lines } = create();
      click(item('boat'), 'Add');
      await flush();
      const sent = lines();
      click(item('boat'), 'One more');
      // Also when the changed line is ready again: it was not refused.
      await flush();
      view.refuse([{ code: 'boat', sent }]);
      await flush();

      expect(lines()).toHaveLength(1);
      expect(noticeOf(view).textContent).toContain('Boat is not available');
    });

    it('holds back only what was sent when the API does not say which', async () => {
      const { view, item, click, lines } = await twice();
      const sent = lines();
      click(rows(item('boat'))[1], 'One more');
      await flush();
      view.refuse([{ code: 'boat', sent }]);
      await flush();

      expect(lines()).toHaveLength(1);
      expect(lines()[0].quantity).toBe(2);
      expect(noticeOf(view).querySelectorAll('p')).toHaveLength(1);
      expect(noticeOf(view).textContent).toContain('Boat (Fri 10 Jul');
    });

    it('does not name a line that was added after the request', async () => {
      const { view, item, click, lines } = create();
      click(item('boat'), 'Add');
      await flush();
      const sent = lines();
      click(item('boat'), 'Remove');
      click(item('boat'), 'Add');
      view.refuse([{ code: 'boat', sent }]);
      await flush();

      expect(lines()).toHaveLength(1);
      expect(noticeOf(view).textContent).not.toContain('Boat');
    });

    /** One boat with a line on each day; the second moves to the first day. */
    async function blockedLater() {
      const section = await twice();
      price.mockResolvedValue(quote({ remaining: 1 }));
      // The free windows are out of date: they still offer the time.
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');
      section.view.showIncomplete();
      await flush();
      expect(noticeOf(section.view).querySelectorAll('p')).toHaveLength(1);
      section.click(rows(section.item('boat'))[0], 'Change');
      return section;
    }

    it('keeps naming a line while an earlier one is loading', async () => {
      const section = await blockedLater();
      const { view, item, lines } = section;
      const slow = deferred<unknown>();
      price.mockReturnValueOnce(slow.promise);
      await press(section, '.bu-extra-time button', '10:00');
      expect(noticeOf(view).textContent).toContain('Boat (Fri 10 Jul');
      slow.resolve(quote({ remaining: 1 }));
      await flush();

      expect(lines()).toHaveLength(1);
      expect(rows(item('boat'))[1].textContent).toContain('You already have');
      expect(noticeOf(view).textContent).toContain('has not been made');
      expect(noticeOf(view).textContent).toContain('Boat (Fri 10 Jul');
    });

    it('is ready once an earlier line makes room', async () => {
      const section = await blockedLater();
      await press(section, '.bu-extra-day button', 'Sun 12 Jul');

      expect(section.lines()).toHaveLength(2);
      expect(noticeOf(section.view).textContent).toBe(READY);
    });

    it('names a later line that is blocked by one that was loading', async () => {
      const section = await twice();
      const { view, lines } = section;
      price.mockResolvedValue(quote({ remaining: 1 }));
      view.recheck();
      await flush();
      section.click(rows(section.item('boat'))[0], 'Change');
      const slow = deferred<unknown>();
      price.mockReturnValueOnce(slow.promise);
      section.click(
        section.item('boat').querySelector('.bu-extra-day')!,
        'Sat 11 Jul'
      );
      await flush();
      expect(lines()).toHaveLength(1);
      // Pressing the button asks again for what is loading.
      price.mockReturnValueOnce(slow.promise);
      view.showIncomplete();
      expect(noticeOf(view).querySelectorAll('p')).toHaveLength(1);
      slow.resolve(quote({ remaining: 1 }));
      await flush();

      expect(lines()).toHaveLength(1);
      expect(noticeOf(view).textContent).toContain('has not been made');
      expect(noticeOf(view).querySelectorAll('p')).toHaveLength(1);
      expect(noticeOf(view).textContent).toContain('is not available');
    });

    it('still tells what new dates removed when the price is refused', async () => {
      const { view, item, click, lines } = create();
      click(item('boat'), 'Add');
      click(item('wood'), 'Add');
      await flush();
      view.setStay('2026-08-01', '2026-08-02');
      await flush();
      view.refusePrice([{ code: 'wood', line: lines()[0] }]);
      await flush();

      expect(noticeOf(view).textContent).toContain('fell outside');
      expect(noticeOf(view).textContent).toContain('Firewood is not available');
      // Trying to book is about what is in the way now.
      view.showIncomplete();
      expect(noticeOf(view).textContent).not.toContain('fell outside');
    });

    it('gives a time that comes free to one waiting line', async () => {
      const section = await waiting([wood]);
      const { view, item, click, lines } = section;
      click(item('wood'), 'Add');
      click(item('boat'), ANOTHER);
      await flush();
      await press(section, '.bu-extra-day button', 'Fri 10 Jul');
      expect(rows(item('boat'))[2].textContent).toContain('No times');
      price.mockResolvedValue(quote({ remaining: 1 }));
      // What is free is forgotten, and no open line asks for it again.
      click(rows(item('boat'))[2], 'Close');
      view.refusePrice([{ code: 'wood', line: lines()[1] }]);
      await flush();
      rows(item('boat'))[0]
        .querySelector<HTMLButtonElement>('[aria-label^="Remove"]')!
        .click();
      await flush();

      expect(lines()).toHaveLength(1);
      expect(rows(item('boat'))).toHaveLength(2);
      // The other one still waits, so it is asked again next time.
      expect(rows(item('boat'))[1].textContent).toContain('No times');
    });

    it('keeps the place of the keyboard in the notice', async () => {
      const { view, item, click } = create();
      price.mockResolvedValue(quote({ available: false }));
      click(item('boat'), 'Add');
      click(item('wood'), 'Add');
      await flush();
      view.showIncomplete();
      await flush();
      const removes = () =>
        Array.from(noticeOf(view).querySelectorAll('button'));
      expect(removes().map((node) => node.getAttribute('aria-label'))).toEqual([
        'Remove Boat (Fri 10 Jul, 09:00 – 10:00 · 1 h)',
        'Remove Firewood'
      ]);

      // Another line goes: the focus stays on this one.
      removes()[1].focus();
      removes()[0].click();
      expect(document.activeElement).toBe(removes()[0]);
      expect(removes()[0].getAttribute('aria-label')).toBe('Remove Firewood');

      // Its own line goes: back to the top of the section.
      removes()[0].click();
      expect(document.activeElement).toBe(view.element.querySelector('h2'));
    });

    it('names every refused line that was changed', async () => {
      const { view, item, click, lines } = await twice();
      const [first, second] = lines();
      click(rows(item('boat'))[1], 'One more');
      click(rows(item('boat'))[0], 'Change');
      click(rows(item('boat'))[0], 'One more');
      await flush();
      view.refuse([
        { code: 'boat', line: first },
        { code: 'boat', line: second }
      ]);
      await flush();

      expect(noticeOf(view).querySelectorAll('p')).toHaveLength(2);
      expect(noticeOf(view).textContent).toContain('Boat (Fri 10 Jul, 09:00');
      expect(noticeOf(view).textContent).toContain('Boat (Sat 11 Jul, 09:00');
    });

    it('keeps naming another blocked line of the same rental', async () => {
      const { view, click, lines } = await twice();
      price.mockResolvedValue(quote({ available: false }));
      view.recheck();
      await flush();
      view.showIncomplete();
      await flush();
      expect(noticeOf(view).querySelectorAll('p')).toHaveLength(2);

      click(noticeOf(view), 'Remove');
      await flush();
      expect(lines()).toEqual([]);
      expect(noticeOf(view).textContent).toContain('has not been made');
      expect(noticeOf(view).textContent).toContain('Boat (Sat 11 Jul');
      expect(noticeOf(view).textContent).not.toContain('Fri 10 Jul');
    });

    it('keeps what the price refused when the booking is refused later', async () => {
      const { view, item, click, lines } = create();
      click(item('boat'), 'Add');
      click(item('wood'), 'Add');
      await flush();
      const [boatLine, woodLine] = lines();
      view.refusePrice([{ code: 'wood', line: woodLine }]);
      view.refuse([{ code: 'boat', line: boatLine }]);
      await flush();

      expect(noticeOf(view).textContent).toContain('has not been made');
      expect(noticeOf(view).textContent).toContain('Boat (Fri 10 Jul');
      expect(noticeOf(view).textContent).toContain('Firewood');
    });

    it('does not call an extra unavailable when its request failed', async () => {
      const { view, item, click } = create();
      price.mockRejectedValue(new Error('offline'));
      click(item('wood'), 'Add');
      await flush();
      view.showIncomplete();
      await flush();
      expect(noticeOf(view).textContent).toContain('Firewood: ');
      expect(noticeOf(view).textContent).not.toContain('not available');

      // Trying to book asks again.
      price.mockResolvedValue(quote());
      view.showIncomplete();
      await flush();
      expect(noticeOf(view).textContent).toBe(READY);
    });

    it('does not hold an extra back for a refusal of the previous stay', async () => {
      const { view, item, click, lines, incomplete } = create();
      click(item('wood'), 'Add');
      await flush();
      const [line] = lines();
      view.setStay('2026-08-01', '2026-08-02');
      await flush();
      view.refuse([{ code: 'wood', line }]);
      await flush();

      expect(lines()).toEqual([{ code: 'wood', quantity: 1 }]);
      expect(incomplete()).toEqual([]);
      expect(noticeOf(view).textContent).toBe(
        'Your booking has not been made yet'
      );
    });

    it('names a line once when its new version is refused as well', async () => {
      const { view, item, click, lines } = create();
      click(item('boat'), 'Add');
      await flush();
      const [line] = lines();
      click(item('boat'), 'One more');
      await flush();
      view.refuse([{ code: 'boat', line }]);
      view.refusePrice([{ code: 'boat', line: lines()[0] }]);
      await flush();

      expect(noticeOf(view).querySelectorAll('p')).toHaveLength(1);
      expect(noticeOf(view).querySelector('button')).not.toBeNull();
    });

    it.each(['refusal', 'recheck'])(
      'shows what is free on the filtered day after a %s',
      async (reason) => {
        const { view, item, click, selects, lines } = create();
        click(item('wood'), 'Add');
        change(selects()[0], '2026-07-11');
        await flush();
        if (reason === 'refusal') {
          view.refusePrice([{ code: 'wood', line: lines()[0] }]);
        } else view.recheck();
        await flush();
        expect(item('boat').querySelector('.bu-extra-free')).not.toBeNull();
      }
    );

    it('does not name a refused line that was changed and then removed', async () => {
      const { view, item, click, lines } = create();
      click(item('wood'), 'Add');
      await flush();
      const [line] = lines();
      click(item('wood'), 'One more');
      click(item('wood'), 'Remove');
      view.refuse([{ code: 'wood', line }]);

      expect(noticeOf(view).textContent).toBe(
        'Your booking has not been made yet'
      );
    });

    it('names a refused line that was changed in the meantime', async () => {
      const { view, item, click, lines } = create();
      click(item('boat'), 'Add');
      click(item('wood'), 'Add');
      await flush();
      const [boatLine, woodLine] = lines();
      click(item('boat'), 'One more');
      click(item('wood'), 'One more');
      await flush();
      view.refuse([
        { code: 'boat', line: boatLine },
        { code: 'wood', line: woodLine }
      ]);
      await flush();

      expect(lines()).toHaveLength(2);
      expect(noticeOf(view).textContent).toContain('Boat (Fri 10 Jul, 09:00');
      expect(noticeOf(view).textContent).toContain('Firewood is not available');
      expect(noticeOf(view).querySelector('button')).toBeNull();
      // The price does not bring it up again.
      view.refusePrice([{ code: 'boat', line: boatLine }]);
      expect(lines()).toHaveLength(2);

      click(item('boat'), 'One fewer');
      expect(noticeOf(view).textContent).not.toContain('Boat');
      expect(noticeOf(view).textContent).toContain('Firewood');
    });

    it.each(['resolves', 'fails'])(
      'ignores older availability that %s after it was forgotten',
      async (outcome) => {
        const { view, selects, item, $ } = create();
        const old = deferred<unknown>();
        free.mockReturnValue(old.promise);
        change(selects()[0], '2026-07-11');
        free.mockImplementation((_c, _code, date: string) =>
          Promise.resolve(windowsFor(date))
        );
        view.setStay('2026-07-10', '2026-07-13');
        await flush();
        expect($('.bu-extra-free')).not.toBeNull();

        if (outcome === 'fails') old.reject(new Error('x'));
        else old.resolve([]);
        await flush();
        const calls = free.mock.calls.length;
        change(selects()[0], '2026-07-11');
        // The newer answers are still known.
        expect(free.mock.calls.length).toBe(calls);
        expect(item('boat').textContent).not.toContain('Full');
        expect($('.bu-extra-free')).not.toBeNull();
      }
    );

    it('checks every line again after an unnamed clash', async () => {
      const { view } = await twice();
      const calls = price.mock.calls.length;
      view.recheck();
      await flush();
      expect(price.mock.calls.length).toBe(calls + 2);
      expect(view.element.textContent).toContain('may just have been taken');
    });

    it('drops only the lines outside the new dates', async () => {
      const { view, lines } = await twice();
      view.setStay('2026-07-11', '2026-07-12');
      await flush();

      expect(lines()).toHaveLength(1);
      expect(lines()[0].starts_at).toBe('2026-07-11T09:00:00.000Z');
      expect(view.element.textContent).toContain('Boat (Fri 10 Jul, 09:00');
    });

    it('drops a line that would end after the new departure', async () => {
      free.mockResolvedValue([
        { starts_at: '2026-07-10T23:00:00Z', ends_at: '2026-07-11T01:00:00Z' }
      ]);
      const { view, item, click, lines } = create([
        article({ time_zone: 'UTC', min_duration_minutes: 120 })
      ]);
      click(item('boat'), 'Add');
      await flush();
      view.setStay('2026-07-09', '2026-07-10');
      await flush();

      expect(lines()).toEqual([]);
      expect(view.element.textContent).toContain('fell outside');
    });

    it('starts on the first day again once every day has a line', async () => {
      const { item, click, lines } = await twice();
      click(item('boat'), ANOTHER);
      await flush();
      click(item('boat'), ANOTHER);
      await flush();
      expect(lines()[3].starts_at).toContain('2026-07-10');
    });

    it('keeps or drops a line without a time by its day', async () => {
      free.mockResolvedValue([]);
      const { view, item, click } = create();
      click(item('boat'), 'Add');
      await flush();
      view.setStay('2026-07-10', '2026-07-11');
      await flush();
      expect(item('boat').classList).toContain('bu-added');

      view.setStay('2026-07-11', '2026-07-12');
      await flush();
      expect(item('boat').classList).not.toContain('bu-added');
      expect(view.element.textContent).toContain('Boat fell outside');
    });

    it('ignores availability that arrives for a removed line', async () => {
      const { item, click, lines, selects } = create();
      click(item('boat'), 'Add');
      await flush();
      const shared = deferred<unknown>();
      free.mockImplementation((_c, _code, date: string, quantity: number) =>
        quantity > 1 ? shared.promise : Promise.resolve(windowsFor(date))
      );
      // A new line on the day of the first one asks for two units.
      change(selects()[0], '2026-07-10');
      click(item('boat'), ANOTHER);
      await flush();
      rows(item('boat'))[1]
        .querySelector<HTMLButtonElement>('[aria-label^="Remove"]')!
        .click();
      shared.resolve([]);
      await flush();
      expect(lines()).toHaveLength(1);
    });
  });
});

describe('createExtrasView with what was added to an earlier view', () => {
  const build = (memory = createExtrasMemory()) => {
    const onChange = jest.fn();
    const view = createExtrasView({
      config,
      objectCode: 'NL1',
      articles: [wood],
      currency: 'EUR',
      onChange,
      memory
    });
    document.body.replaceChildren(view.element);
    const lines = () => onChange.mock.lastCall![0];
    return { view, lines, memory };
  };
  const addWood = (element: HTMLElement) =>
    element
      .querySelector<HTMLButtonElement>('[data-focus="wood|toggle"]')!
      .click();

  beforeEach(() => price.mockReset().mockResolvedValue(quote()));

  it('has the same lines, and takes a refusal of what was sent', async () => {
    const first = build();
    first.view.setStay('2026-07-10', '2026-07-12');
    addWood(first.view.element);
    await flush();
    const [sent] = first.lines();
    first.view.dispose();

    const second = build(first.memory);
    second.view.setStay('2026-07-10', '2026-07-12');
    await flush();
    expect(second.lines()[0]).toBe(sent);

    second.view.refuse([{ code: 'wood', line: sent }]);
    expect(
      second.view.element.querySelector('[role="alert"]')!.textContent
    ).toContain('Your booking has not been made yet');
  });

  it('checks the lines again for another stay', async () => {
    const first = build();
    first.view.setStay('2026-07-10', '2026-07-12');
    addWood(first.view.element);
    await flush();
    const [sent] = first.lines();

    const second = build(first.memory);
    second.view.setStay('2026-07-10', '2026-07-13');
    await flush();
    expect(second.lines()).toEqual([sent]);
    expect(second.lines()[0]).not.toBe(sent);
  });

  it('shows other texts of the same articles', () => {
    const { view } = build();
    view.setStay('2026-07-10', '2026-07-12');
    view.setArticles([{ ...wood, name: 'Brandhout' }]);
    expect(view.element.textContent).toContain('Brandhout');
  });
});
