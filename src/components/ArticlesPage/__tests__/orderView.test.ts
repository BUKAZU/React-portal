import {
  ArticleApiError,
  createOrder,
  fetchFreeWindows,
  fetchQuote,
  startPayment,
  type Article
} from '../../../_lib/articles';
import { addDays } from '../../../_lib/article_times';
import { loadCountries } from '../../../_lib/countries';
import { redirectTo } from '../../../_lib/navigation';
import type { CartLine } from '../../../_lib/article_cart';
import { createOrderView } from '../orderView';
import type { Choice } from '../shared';
import {
  article,
  change,
  config,
  deferred,
  flush,
  order,
  quote
} from '../../../__mocks__/articleFixtures';

jest.mock('../../../_lib/articles', () => ({
  ...jest.requireActual('../../../_lib/articles'),
  createOrder: jest.fn(),
  fetchFreeWindows: jest.fn(),
  fetchQuote: jest.fn(),
  startPayment: jest.fn()
}));
jest.mock('../../../_lib/countries', () => ({ loadCountries: jest.fn() }));
jest.mock('../../../_lib/navigation', () => ({ redirectTo: jest.fn() }));

const create_ = createOrder as jest.Mock;
const free = fetchFreeWindows as jest.Mock;
const price = fetchQuote as jest.Mock;
const pay = startPayment as jest.Mock;
const countries = loadCountries as jest.Mock;

const tomorrow = addDays(new Date(), 1);
const windows = [
  {
    starts_at: `${tomorrow}T09:00:00Z`,
    ends_at: `${tomorrow}T13:00:00Z`
  }
];

function create(
  values: Partial<Article> = {},
  isActive = () => true,
  choice: Choice = {
    date: tomorrow,
    time: '11:00',
    minutes: 120,
    quantity: 1
  }
) {
  const onBack = jest.fn();
  const onPlaced = jest.fn();
  const view = createOrderView({
    config,
    isActive,
    article: article({ time_zone: 'UTC', ...values }),
    choice,
    cart: [],
    onAdd: jest.fn(),
    onRemove: jest.fn(),
    onBack,
    onPlaced
  });
  const $ = <T extends Element = HTMLElement>(selector: string) =>
    view.querySelector(selector) as T;
  const submit = () => $<HTMLButtonElement>('[type=submit]');
  const send = () => $('form').dispatchEvent(new Event('submit'));
  const chip = (value: string) =>
    Array.from(view.querySelectorAll<HTMLButtonElement>('.bu-chip')).find(
      (node) => node.dataset.value === value || node.textContent === value
    )!;
  return { view, $, submit, send, chip, onBack, onPlaced };
}

describe('article order view', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    free.mockResolvedValue(windows);
    price.mockResolvedValue(quote());
    countries.mockResolvedValue([{ alpha2: 'NL', name: 'Netherlands' }]);
    create_.mockResolvedValue(
      order({ access_token: 'tok', balance_due: '25' })
    );
    pay.mockResolvedValue('https://pay.test');
  });

  it('shows price, deposit and country list for the chosen period', async () => {
    price.mockResolvedValue(
      quote({ deposit_total: '50', total: '75', due_online: '75' })
    );
    const { view, submit, chip, $, onBack } = create();
    await flush();

    expect(submit().disabled).toBe(false);
    expect(view.textContent).toContain('€25.00');
    expect(view.textContent).toContain('A deposit of €50.00 is part of');
    expect(view.textContent).toContain('Pay now€75.00');
    expect(chip('11:00').getAttribute('aria-pressed')).toBe('true');
    expect($('option[value=NL]')).not.toBeNull();
    $<HTMLButtonElement>('.bu-link-button').click();
    expect(onBack).toHaveBeenCalled();
  });

  it('orders in the chosen currency from the sticky bar', async () => {
    const { $, view } = create({}, () => true, {
      date: tomorrow,
      time: '11:00',
      minutes: 120,
      quantity: 1,
      currency: 'GBP'
    });
    await flush();
    const bar = $('.bu-article-bar');
    expect(bar.textContent).toContain('1 × Boat');
    expect(bar.querySelector('button')!.disabled).toBe(false);
    expect(price.mock.calls[0][4]).toBe('GBP');

    view.querySelector('form')!.dispatchEvent(new Event('submit'));
    await flush();
    expect(create_.mock.calls[0][1].currency).toBe('GBP');
  });

  it('keeps a searched date beyond the day chips', async () => {
    const later = addDays(new Date(), 60);
    const { $ } = create({}, () => true, {
      date: later,
      time: '11:00',
      minutes: 120,
      quantity: 1
    });
    await flush();
    const input = $<HTMLInputElement>('input[type=date]');
    expect(input.value).toBe(later);
    expect(input.max).toBe('');
    expect(free.mock.calls[0][2]).toBe(later);

    const furthest = addDays(new Date(), 200);
    change(input, furthest);
    await flush();
    expect(free.mock.calls[1][2]).toBe(furthest);
  });

  it('refuses dates outside the booking range', async () => {
    const { $ } = create({ max_advance_days: 30 });
    await flush();
    const input = $<HTMLInputElement>('input[type=date]');
    expect(input.max).toBe(addDays(new Date(), 30));

    change(input, addDays(new Date(), 31));
    change(input, '');
    await flush();
    expect(free).toHaveBeenCalledTimes(1);
  });

  it('shows when the article has to be returned', async () => {
    const { $, chip } = create();
    await flush();
    const summary = $('.bu-article-summary');
    expect(summary.textContent).toMatch(/Return: .+, 13:00/);
    expect($('.bu-article-bar').textContent).toContain('Return:');

    chip('60').click();
    await flush();
    expect(summary.textContent).toMatch(/Return: .+, 12:00/);
  });

  it('locks the form while the order is being placed', async () => {
    const pending = deferred<never>();
    create_.mockReturnValue(pending.promise);
    const { $, send, submit, chip } = create();
    await flush();
    change($('[name=email]'), 'a@b.test');
    send();

    expect($<HTMLInputElement>('[name=email]').disabled).toBe(true);
    expect(chip('60').disabled).toBe(true);
    expect(create_.mock.calls[0][1].email).toBe('a@b.test');

    pending.reject(new Error('x'));
    await flush();
    expect($<HTMLInputElement>('[name=email]').disabled).toBe(false);
    expect(submit().disabled).toBe(false);
  });

  it.each(['order', 'payment', 'failure'])(
    'does nothing once the guest left during the %s',
    async (stage) => {
      const pending = deferred<unknown>();
      if (stage === 'payment') pay.mockReturnValue(pending.promise);
      else create_.mockReturnValue(pending.promise);
      let active = true;
      const { send, onPlaced } = create({}, () => active);
      await flush();
      send();
      await flush();

      active = false;
      if (stage === 'failure') pending.reject(new Error('x'));
      else if (stage === 'payment') pending.resolve('https://pay.test');
      else pending.resolve(order({ access_token: 'tok' }));
      await flush();

      expect(redirectTo).not.toHaveBeenCalled();
      expect(onPlaced).not.toHaveBeenCalled();
    }
  );

  it('reloads when date, duration, time or quantity change', async () => {
    const { chip, $, view } = create();
    await flush();

    chip('60').click();
    await flush();
    chip('12:00').click();
    await flush();
    chip(addDays(new Date(), 2)).click();
    await flush();
    const more = $<HTMLButtonElement>('[aria-label="One more"]');
    more.click();
    await flush();
    const calls = price.mock.calls.length;
    more.click(); // already at the maximum
    expect(price.mock.calls.length).toBe(calls);
    expect(view.textContent).toContain('2 × Boat');
    $<HTMLButtonElement>('[aria-label="One fewer"]').click();
    await flush();
    expect(view.textContent).toContain('1 × Boat');
  });

  it('places the order and sends the guest to the payment page', async () => {
    const { $, send } = create();
    await flush();
    change($('[name=email]'), ' a@b.test ');
    send();
    send(); // a double submit is ignored
    await flush();

    expect(create_).toHaveBeenCalledTimes(1);
    expect(create_.mock.calls[0][1]).toMatchObject({
      email: 'a@b.test',
      language: 'en',
      lines: [
        {
          code: 'boat',
          quantity: 1,
          starts_at: `${tomorrow}T11:00:00.000Z`,
          ends_at: `${tomorrow}T13:00:00.000Z`
        }
      ]
    });
    expect(pay.mock.calls[0][2]).toContain('bu_order=tok');
    expect(redirectTo).toHaveBeenCalledWith('https://pay.test');
  });

  it('goes straight to the status when nothing is due', async () => {
    create_.mockResolvedValue(order({ access_token: 'tok' }));
    const { send, onPlaced } = create();
    await flush();
    send();
    await flush();
    expect(onPlaced).toHaveBeenCalledWith('tok');
    expect(pay).not.toHaveBeenCalled();
  });

  it('goes to the status when the payment cannot be started', async () => {
    pay.mockRejectedValue(new Error('x'));
    const { send, onPlaced } = create();
    await flush();
    send();
    await flush();
    expect(onPlaced).toHaveBeenCalledWith('tok');
  });

  it('shows why an order was refused and allows a retry', async () => {
    create_.mockRejectedValue(new ArticleApiError(422, 'Taken'));
    const { send, submit, view, onPlaced } = create();
    await flush();
    send();
    await flush();
    expect(view.textContent).toContain('Taken');
    expect(submit().disabled).toBe(false);
    expect(onPlaced).not.toHaveBeenCalled();
  });

  it('orders a sellable article without a period or terms', async () => {
    const { $, send, submit, view } = create({
      article_type: 'sellable',
      terms: null,
      image_url: null,
      description: null,
      category: null,
      deposit_amount: null,
      max_quantity_per_order: null,
      max_advance_days: 0
    });
    await flush();
    expect(free).not.toHaveBeenCalled();
    expect(view.textContent).not.toContain('Return:');
    expect($('[type=checkbox]')).toBeNull();
    expect(view.textContent).toContain('Small boat');
    expect(submit().disabled).toBe(false);
    send();
    await flush();
    expect(create_.mock.calls[0][1].lines).toEqual([
      { code: 'boat', quantity: 1 }
    ]);
  });

  it('falls back to valid choices and blocks when no time is free', async () => {
    free.mockResolvedValue([]);
    const { view, submit } = create({}, () => true, {
      date: '2000-01-01',
      time: '03:00',
      minutes: 999,
      quantity: 9
    });
    await flush();
    expect(view.textContent).toContain('No times available');
    expect(view.textContent).toContain('2 × Boat');
    expect(submit().disabled).toBe(true);
    expect(price).not.toHaveBeenCalled();
  });

  it('blocks an unavailable or unpriced period', async () => {
    price.mockResolvedValue(
      quote({ available: false, priced: false, sub_total: null })
    );
    const { view, submit, send } = create();
    await flush();
    expect(view.textContent).toContain('Not available at this time');
    expect(submit().disabled).toBe(true);
    send();
    expect(create_).not.toHaveBeenCalled();
  });

  it('shows errors from availability and survives a missing country list', async () => {
    countries.mockRejectedValue(new Error('x'));
    free.mockRejectedValue(new ArticleApiError(404, 'Gone'));
    const { view } = create();
    await flush();
    expect(view.textContent).toContain('Gone');
  });

  it('drops late answers', async () => {
    let active = false;
    create({}, () => active);
    await flush();
    expect(price).not.toHaveBeenCalled();

    create({ article_type: 'sellable' }, () => active);
    free.mockRejectedValue(new Error('x'));
    const failed = create({}, () => active);
    await flush();
    expect(failed.$('.bu-article-message').textContent).toBe('');

    active = true;
    const slow = deferred<never>();
    free.mockReset();
    free.mockReturnValueOnce(slow.promise).mockResolvedValue(windows);
    const view = create();
    view.chip('60').click();
    await flush();
    slow.reject(new Error('late'));
    await flush();
    expect(view.$('.bu-article-message').textContent).toBe('');
  });

  it('adds the chosen article to the order and pays all at once', async () => {
    const earlier = {
      id: '1',
      code: 'wood',
      quantity: 2,
      title: '2 × Firewood',
      period: '',
      amount: 10,
      currency: 'EUR',
      deposit: 5,
      dueOnline: 15,
      dueOnSite: 0,
      terms: 'Dry only'
    };
    const cart = [earlier, { ...earlier, id: '2', period: 'Fri' }];
    price.mockResolvedValue(
      quote({ deposit_total: '50', total: '75', due_online: '75' })
    );
    const onAdd = jest.fn();
    const view = createOrderView({
      config,
      isActive: () => true,
      article: article({ time_zone: 'UTC' }),
      choice: { date: tomorrow, time: '11:00', minutes: 120, quantity: 1 },
      cart,
      onAdd,
      onRemove: (id) => {
        cart.splice(
          cart.findIndex((line) => line.id === id),
          1
        );
      },
      onBack: jest.fn(),
      onPlaced: jest.fn()
    });
    await flush();
    const summary = view.querySelector('.bu-article-summary')!;
    // Prices 10 + 10 + 25, and with the deposits on top what is paid now.
    expect(summary.textContent).toContain('€45.00');
    expect(summary.textContent).toContain('Pay now€105.00');
    expect(summary.textContent).toContain('A deposit of €60.00');
    expect(view.querySelector('.bu-article-bar')!.textContent).toContain(
      '3 articles'
    );
    expect(view.textContent).toContain('Dry only');

    summary.querySelector<HTMLButtonElement>('.bu-link-button')!.click();
    expect(summary.textContent).toContain('€35.00');
    expect(summary.textContent).toContain('Pay now€90.00');

    summary.querySelector<HTMLButtonElement>('.bu-extra-secondary')!.click();
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'boat', amount: 25 })
    );

    view.querySelector('form')!.dispatchEvent(new Event('submit'));
    await flush();
    expect(
      create_.mock.calls[0][1].lines.map((l: { code: string }) => l.code)
    ).toEqual(['wood', 'boat']);
  });

  it('checks out the order without opening an article', async () => {
    const line = {
      id: '1',
      code: 'wood',
      quantity: 2,
      title: '2 × Firewood',
      period: '',
      amount: 10,
      currency: 'EUR',
      deposit: 5,
      dueOnline: 15,
      dueOnSite: 0,
      terms: null
    };
    const cart = [line];
    const view = createOrderView({
      config,
      isActive: () => true,
      choice: { date: tomorrow, time: '11:00', minutes: 120, quantity: 1 },
      cart,
      onAdd: jest.fn(),
      onRemove: () => cart.splice(0, 1),
      onBack: jest.fn(),
      onPlaced: jest.fn()
    });
    await flush();
    expect(free).not.toHaveBeenCalled();
    const submit = view.querySelector<HTMLButtonElement>('[type=submit]')!;
    expect(submit.disabled).toBe(false);
    view.querySelector('form')!.dispatchEvent(new Event('submit'));
    await flush();
    expect(create_.mock.calls[0][1].lines).toEqual([
      { code: 'wood', quantity: 2 }
    ]);

    const empty = [line];
    const other = createOrderView({
      config,
      isActive: () => true,
      choice: { date: tomorrow, time: '11:00', minutes: 120, quantity: 1 },
      cart: empty,
      onAdd: jest.fn(),
      onRemove: () => empty.splice(0, 1),
      onBack: jest.fn(),
      onPlaced: jest.fn()
    });
    other.querySelector<HTMLButtonElement>('.bu-article-lines button')!.click();
    expect(
      other.querySelector<HTMLButtonElement>('[type=submit]')!.disabled
    ).toBe(true);
  });

  it('words a service with one fixed length as a session', async () => {
    const { view } = create({
      article_type: 'service',
      min_duration_minutes: 60,
      max_duration_minutes: 60
    });
    await flush();
    expect(view.textContent).toContain('Persons');
    expect(view.textContent).toContain('Ends:');
    expect(view.textContent).toContain('I accept the terms');
    expect(view.textContent).not.toContain('Duration');
  });

  const summaryRows = (view: HTMLElement) =>
    Array.from(
      view.querySelectorAll('.bu-article-totals .bu-article-total'),
      (row) => Array.from(row.children, (cell) => cell.textContent)
    );

  it('shows what is paid now and what on site', async () => {
    const line = {
      id: '1',
      code: 'a',
      quantity: 1,
      title: 'A',
      period: '',
      amount: 10,
      currency: 'EUR',
      deposit: 20,
      dueOnline: 30,
      dueOnSite: 0,
      terms: null
    };
    const onSite = {
      ...line,
      id: '2',
      title: 'B',
      deposit: 50,
      dueOnline: 0,
      dueOnSite: 60
    };
    const view = createOrderView({
      config,
      isActive: () => true,
      choice: { date: tomorrow, time: '11:00', minutes: 120, quantity: 1 },
      cart: [line, onSite],
      onAdd: jest.fn(),
      onRemove: jest.fn(),
      onBack: jest.fn(),
      onPlaced: jest.fn()
    });
    await flush();
    expect(summaryRows(view)).toEqual([
      ['Price (incl. VAT)', '€20.00'],
      ['Deposit', '€70.00'],
      ['To pay on site', '€60.00'],
      ['Pay now', '€30.00']
    ]);
    expect(view.textContent).toContain(
      'A deposit of €20.00 is part of the payment'
    );
    expect(view.textContent).toContain('A deposit of €50.00 is paid on site');
    expect(view.querySelector('.bu-article-bar strong')?.textContent).toBe(
      'Pay now €30.00 · To pay on site €60.00'
    );
    const added = view.querySelectorAll('.bu-article-lines > div');
    expect(added[0].textContent).not.toContain('To pay on site');
    expect(added[1].textContent).toContain('To pay on site');
  });

  it('keeps a pay-on-site article out of what is paid now', async () => {
    price.mockResolvedValue(
      quote({
        total: '25',
        pay_on_site: true,
        due_online: '0',
        due_on_site: '25'
      })
    );
    const { view } = create();
    await flush();
    expect(summaryRows(view)).toEqual([
      ['Price (incl. VAT)', '€25.00'],
      ['To pay on site', '€25.00'],
      ['Pay now', '€0.00']
    ]);
    expect(view.querySelector('.bu-article-bar strong')?.textContent).toBe(
      'Pay now €0.00 · To pay on site €25.00'
    );
    // Nothing to pay online, so the buttons do not promise a payment.
    expect(
      Array.from(
        view.querySelectorAll('[type=submit]'),
        (button) => button.textContent
      )
    ).toEqual(['Order', 'Order']);
  });

  it('shows one total without a deposit or on-site amount', async () => {
    const { view } = create();
    await flush();
    expect(summaryRows(view)).toEqual([['Total (incl. VAT)', '€25.00']]);
  });
});

describe('article order view with the same rental in the order', () => {
  const at = (time: string) => `${tomorrow}T${time}:00Z`;
  const inOrder = (from: string, to: string) => ({
    id: from,
    code: 'boat',
    quantity: 1,
    window: { starts_at: at(from), ends_at: at(to) },
    title: '1 × Boat',
    period: '',
    amount: 25,
    currency: 'EUR',
    deposit: 0,
    dueOnline: 0,
    dueOnSite: 0,
    terms: null
  });

  async function open(
    values: Partial<Article> = {},
    cart: CartLine[] = [inOrder('10:00', '12:00')]
  ) {
    const view = createOrderView({
      config,
      isActive: () => true,
      article: article({ time_zone: 'UTC', ...values }),
      choice: { date: tomorrow, time: '10:00', minutes: 120, quantity: 1 },
      cart,
      onAdd: jest.fn(),
      onRemove: (id) =>
        void cart.splice(
          cart.findIndex((line) => line.id === id),
          1
        ),
      onBack: jest.fn(),
      onPlaced: jest.fn()
    });
    await flush();
    const buttons = () => Array.from(view.querySelectorAll('button'));
    const press = async (text: string) => {
      buttons()
        .find(
          (node) =>
            node.textContent === text ||
            node.getAttribute('aria-label') === text
        )!
        .click();
      await flush();
    };
    const times = () =>
      buttons()
        .filter((node) => node.dataset.value?.includes('T'))
        .map((node) => node.textContent);
    const submit = () =>
      view.querySelector<HTMLButtonElement>('[type=submit]')!;
    return { view, press, times, submit };
  }

  beforeEach(() => {
    jest.resetAllMocks();
    countries.mockResolvedValue([]);
    price.mockResolvedValue(quote({ remaining: 2 }));
    // With both boats needed only the slot after the order's line is free.
    free.mockImplementation((_c, _code, _date, quantity: number) =>
      Promise.resolve(
        quantity > 1
          ? [{ starts_at: at('12:00'), ends_at: at('14:00') }]
          : [{ starts_at: at('09:00'), ends_at: at('14:00') }]
      )
    );
  });

  it('offers only times that fit next to it', async () => {
    price.mockResolvedValue(quote({ remaining: 1 }));
    const { view, press, times, submit } = await open();
    // 10:00 was asked for but the order has the last boat then.
    expect(times()).toEqual(['12:00']);
    expect(view.textContent).toContain('Some times are not shown');
    expect(submit().disabled).toBe(false);

    await press('Remove');
    expect(times()).toContain('09:00');
  });

  it('blocks the order when the quote leaves no unit for it', async () => {
    price.mockResolvedValue(quote({ remaining: 1 }));
    free.mockImplementation((_c, _code, _date, quantity: number) =>
      quantity > 1
        ? Promise.reject(new Error('x'))
        : Promise.resolve([{ starts_at: at('10:00'), ends_at: at('12:00') }])
    );
    const { view, submit } = await open();
    expect(view.textContent).toContain('You already have 1 of these');
    expect(submit().disabled).toBe(true);
  });

  it('keeps saying what is in the way when another line is removed', async () => {
    price.mockResolvedValue(quote({ remaining: 1 }));
    free.mockImplementation((_c, _code, _date, quantity: number) =>
      quantity > 1
        ? Promise.reject(new Error('x'))
        : Promise.resolve([{ starts_at: at('10:00'), ends_at: at('12:00') }])
    );
    const { view, press, submit } = await open({}, [
      { ...inOrder('10:00', '12:00'), id: 'wood', code: 'wood' },
      inOrder('10:00', '12:00')
    ]);
    await press('Remove');
    expect(view.textContent).toContain('You already have 1 of these');
    expect(submit().disabled).toBe(true);

    await press('Remove');
    expect(view.textContent).not.toContain('You already have');
    expect(submit().disabled).toBe(false);
  });

  it('keeps the times of a day when those of an earlier one come in', async () => {
    const later = addDays(new Date(), 2);
    const early = deferred<unknown>();
    const both = (date: string) => [
      { starts_at: `${date}T09:00:00Z`, ends_at: `${date}T14:00:00Z` }
    ];
    free.mockImplementation((_c, _code, date: string, quantity: number) =>
      quantity > 1 && date === tomorrow
        ? early.promise
        : Promise.resolve(both(date))
    );
    const { view, times } = await open({}, [
      inOrder('10:00', '12:00'),
      {
        ...inOrder('10:00', '12:00'),
        id: 'later',
        window: {
          starts_at: `${later}T10:00:00Z`,
          ends_at: `${later}T12:00:00Z`
        }
      }
    ]);
    change(view.querySelector('input[type=date]')!, later);
    await flush();
    const shown = times();
    expect(shown).toContain('10:00');

    early.resolve(both(tomorrow));
    await flush();
    view.querySelector<HTMLButtonElement>('.bu-article-lines button')!.click();
    expect(times()).toEqual(shown);
  });

  it('says so when an available article has no price', async () => {
    price.mockResolvedValue(quote({ priced: false, sub_total: null }));
    const { view, submit } = await open({}, []);
    expect(submit().disabled).toBe(true);
    expect(view.querySelector('.bu-article-message')!.textContent).toContain(
      'Not available'
    );
  });

  it('drops the error of an order once a line is removed from it', async () => {
    create_.mockRejectedValue(new ArticleApiError(422, 'The boat is full'));
    const cart = [
      inOrder('10:00', '12:00'),
      { ...inOrder('12:00', '14:00'), id: 'wood', code: 'wood' }
    ];
    const view = createOrderView({
      config,
      isActive: () => true,
      choice: { date: tomorrow, time: null, minutes: 0, quantity: 1 },
      cart,
      onAdd: jest.fn(),
      onRemove: () => void cart.shift(),
      onBack: jest.fn(),
      onPlaced: jest.fn()
    });
    view.querySelector('form')!.dispatchEvent(new Event('submit'));
    await flush();
    const message = view.querySelector('.bu-article-message')!;
    expect(message.textContent).not.toBe('');
    view.querySelector<HTMLButtonElement>('.bu-article-lines button')!.click();
    expect(message.textContent).toBe('');
  });

  it('does not let the quantity pass what is left', async () => {
    free.mockResolvedValue([{ starts_at: at('09:00'), ends_at: at('14:00') }]);
    const { view, press } = await open({ max_quantity_per_order: 4 });
    const quantity = () =>
      view.querySelector('.bu-article-quantity strong')!.textContent;
    const calls = price.mock.calls.length;
    await press('One more');
    expect(price.mock.calls.length).toBe(calls);
    expect(quantity()).toBe('1');

    await press('Remove');
    await press('One more');
    expect(quantity()).toBe('2');
  });

  it('looks again after removing the line that left no room', async () => {
    free.mockImplementation((_c, _code, _date, quantity: number) =>
      Promise.resolve(
        quantity > 1 ? [] : [{ starts_at: at('10:00'), ends_at: at('12:00') }]
      )
    );
    const { press, times, submit } = await open();
    expect(times()).toEqual([]);
    await press('Remove');
    expect(times()).toEqual(['10:00']);
    expect(submit().disabled).toBe(false);
  });

  it('ignores availability that arrives after the choice changed', async () => {
    const shared = deferred<unknown>();
    free.mockImplementation((_c, _code, _date, quantity: number) =>
      quantity > 1
        ? shared.promise
        : Promise.resolve([{ starts_at: at('09:00'), ends_at: at('14:00') }])
    );
    const { press } = await open();
    await press('One more');
    shared.resolve([]);
    await flush();
    expect(price).not.toHaveBeenCalledWith(
      config,
      'boat',
      1,
      expect.anything(),
      undefined
    );
  });

  it('counts products without a time', async () => {
    const { view, press } = await open({ article_type: 'sellable' });
    await press('One more');
    expect(view.querySelector('.bu-article-quantity strong')!.textContent).toBe(
      '2'
    );
  });
});
