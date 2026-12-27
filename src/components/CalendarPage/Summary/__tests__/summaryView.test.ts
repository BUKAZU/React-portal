import {
  articleCostsSection,
  costRow,
  createCostBreakdown,
  createStayCard,
  mountCostSummary,
  totalsSections,
  type PriceRequest
} from '../summaryView';
import { ArticleRefusedError } from '../../../../_lib/article_extras';
import { PriceUnavailableError } from '../../../../_lib/price';
import type { CostType, PricesType } from '../cost_types';
import type { HouseType } from '../../../../types';
import type { PossibleValues } from '../../formParts/form_types';
import { article, deferred } from '../../../../__mocks__/articleFixtures';

const mockFetchPrice = jest.fn();
jest.mock('../../../../_lib/price', () => ({
  ...jest.requireActual('../../../../_lib/price'),
  fetchPrice: (...args: unknown[]) => mockFetchPrice(...args)
}));

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  mockFetchPrice.mockReset();
});

function cost(overrides: Partial<CostType>): CostType {
  return {
    id: 1,
    on_site: true,
    gl: '0100',
    method: 'per_unit',
    amount: 0,
    name: 'cost',
    ...overrides
  };
}

function prices(overrides: Partial<PricesType> = {}): PricesType {
  return {
    currency: 'EUR',
    rent_price: 100,
    discount: 0,
    discounted_price: 100,
    total_costs: {
      sub_total: 120,
      total_price: 130,
      insurances: { cancel_insurance: 0, insurance_costs: 0 },
      required_costs: { on_site: [], not_on_site: [] },
      optional_costs: { on_site: [], not_on_site: [] }
    },
    required_house_costs: [],
    optional_house_costs: [],
    ...overrides
  };
}

function texts(nodes: Iterable<Element>): (string | null)[] {
  return Array.from(nodes, (node) => node.textContent);
}

describe('costRow', () => {
  it('shows the translated name, description and amount with the method', () => {
    const row = costRow(
      {
        name: 'rent_price',
        amount: 50,
        formatName: true,
        method_name: 'per stay',
        forceMethod: true,
        description: 'more info'
      },
      'USD'
    );
    const [name, price] = Array.from(row.querySelectorAll('td'));
    expect(name.firstChild?.textContent).toBe('Rental price');
    expect(name.querySelector('span')?.getAttribute('style')).toBe(
      'padding: 0px 0px 0px 8px;'
    );
    expect(name.querySelector('.info-button svg')).not.toBeNull();
    expect(name.querySelector('dialog p')?.textContent).toBe('more info');
    expect(price.className).toBe('price');
    expect(price.textContent).toBe('$50.00 per stay');
  });

  it('defaults to EUR and leaves out the method unless forced', () => {
    const row = costRow({ name: 'Linen', amount: 5, method_name: 'per stay' });
    expect(row.querySelector('td')?.textContent).toBe('Linen');
    expect(row.querySelector('td.price')?.textContent).toBe('€5.00');
    expect(row.querySelector('.info-button')).toBeNull();
    expect(
      costRow({ name: 'x', amount: 5, forceMethod: true }).querySelector(
        'td.price'
      )?.textContent
    ).toBe('€5.00');
  });

  it('shows the method name, or nothing, without an amount', () => {
    expect(
      costRow({
        name: 'deposit',
        amount: 0,
        method_name: 'on arrival'
      }).querySelector('td.price')?.textContent
    ).toBe('on arrival');
    expect(
      costRow({ name: 'deposit', amount: -1 }).querySelector('td.price')
        ?.textContent
    ).toBe('');
  });
});

describe('articleCostsSection', () => {
  it('lists the articles, or nothing without any', () => {
    expect(articleCostsSection(prices())).toBeNull();
    expect(articleCostsSection(prices({ article_costs: [] }))).toBeNull();

    const section = articleCostsSection(
      prices({
        article_costs: [
          {
            code: 'a',
            name: 'Boat',
            quantity: 2,
            amount: 50,
            deposit: 0,
            on_site: false
          }
        ]
      })
    ) as HTMLElement;
    expect(section.className).toBe('costs-section');
    expect(section.textContent).toContain('2 × Boat');
    expect(section.querySelector('td.price')?.textContent).toBe('€50.00');
    expect(section.querySelector('small')).toBeNull();
  });

  it('shows the times in the article time zone, or UTC', () => {
    const timed = {
      code: 'a',
      name: 'Boat',
      quantity: 1,
      amount: 25,
      deposit: 0,
      on_site: false,
      starts_at: '2026-07-10T09:00:00Z',
      ends_at: '2026-07-10T11:00:00Z'
    };
    const section = articleCostsSection(
      prices({
        article_costs: [
          timed,
          { ...timed, code: 'b', ends_at: '2026-07-11T09:00:00Z' }
        ]
      }),
      [article({ code: 'a', time_zone: 'Europe/Amsterdam' })]
    ) as HTMLElement;
    const [first, second] = Array.from(section.querySelectorAll('small'));
    expect(first.className).toBe('bu-cost-period');
    expect(first.textContent).toContain('11:00 – 13:00 · 2 h');
    expect(second.textContent).toMatch(/09:00 – .*11 Jul, 09:00/);
  });

  it('shows the basis of whole-stay articles instead of their times', () => {
    const stayLine = {
      deposit: 0,
      on_site: false,
      quantity: 2,
      starts_at: '2026-07-10T15:00:00Z',
      ends_at: '2026-07-17T10:00:00Z'
    };
    const render = (nights?: number) =>
      articleCostsSection(
        prices({
          nights,
          article_costs: [
            {
              ...stayLine,
              code: 'linen',
              name: 'Linen',
              unit_price: 70,
              amount: 140
            },
            { ...stayLine, code: 'cot', name: 'Cot', amount: 30 }
          ]
        }),
        [
          article({
            code: 'linen',
            booked_per_stay: true,
            stay_price_basis: 'per_night'
          }),
          article({
            code: 'cot',
            booked_per_stay: true,
            stay_price_basis: 'per_stay'
          })
        ]
      ) as HTMLElement;

    const section = render(7);
    expect(texts(section.querySelectorAll('small'))).toEqual([
      '7 nights × €10.00',
      'For your whole stay'
    ]);
    expect(section.textContent).toContain('€140.00');
    // Without the nights from the API it cannot split the amount.
    expect(render(undefined).querySelector('small')?.textContent).toBe(
      'For your whole stay'
    );
  });
});

describe('totalsSections', () => {
  const withDeposit = (extra: Partial<PricesType>): PricesType => {
    const base = prices(extra);
    return {
      ...base,
      total_costs: {
        ...base.total_costs,
        required_costs: { on_site: [cost({ amount: 50 })], not_on_site: [] }
      },
      required_house_costs: [cost({ gl: '0120', name: 'Deposit' })]
    };
  };

  it('shows the sub total, the deposits and the total including them', () => {
    const [subTotal, deposits, total] = totalsSections(
      withDeposit({ amount_due: 170 })
    );
    const subTotalCells = subTotal.querySelectorAll('th');
    expect(subTotalCells[0].textContent).toBe('Total');
    expect(subTotalCells[0].getAttribute('style')).toBe(
      'text-align: left; text-transform: capitalize;'
    );
    expect(subTotalCells[1].textContent).toBe('€120.00');
    expect(subTotalCells[1].getAttribute('style')).toBe('font-size: 18px;');
    expect(texts(deposits.querySelectorAll('td'))).toEqual([
      'Deposit',
      '€50.00'
    ]);
    expect(total.querySelector('th')?.textContent).toBe(
      'Total including deposit'
    );
    expect(total.querySelector('td.price')?.textContent).toBe('€170.00');
  });

  it('does not claim the deposit is included without amount_due', () => {
    const sections = totalsSections(withDeposit({}));
    expect(sections).toHaveLength(3);
    expect(sections[2].querySelector('th')?.textContent).toBe('Total');
    expect(sections[2].querySelector('td.price')?.textContent).toBe('€130.00');
  });

  it('leaves out empty deposits and a final total equal to the sub total', () => {
    const [subTotal, total] = totalsSections(prices());
    expect(subTotal.querySelector('th.price')?.textContent).toBe('€120.00');
    expect(total.querySelector('td.price')?.textContent).toBe('€130.00');
    expect(totalsSections(prices({ amount_due: 120 }))).toHaveLength(1);
  });
});

describe('createCostBreakdown', () => {
  it('stacks the sections in display order', () => {
    const base = prices({
      discount: 10,
      discounted_price: 90,
      article_costs: [
        {
          code: 'a',
          name: 'Boat',
          quantity: 1,
          amount: 5,
          deposit: 0,
          on_site: false
        }
      ]
    });
    const fragment = createCostBreakdown({
      ...base,
      total_costs: {
        ...base.total_costs,
        insurances: { cancel_insurance: 4, insurance_costs: 0 },
        optional_costs: {
          on_site: [],
          not_on_site: [cost({ id: 7, amount: 3 })]
        }
      },
      required_house_costs: [cost({ id: 6, method: 'none', name: 'Tax' })],
      optional_house_costs: [cost({ id: 7, on_site: false, name: 'Wood' })]
    });
    const sections = Array.from(fragment.children);
    expect(sections.every((node) => node.className === 'costs-section')).toBe(
      true
    );
    expect(
      sections.map((node) => node.querySelector('td')?.textContent)
    ).toEqual([
      'Rental price',
      'Cancellation insurance',
      'Wood',
      '1 × Boat',
      'Tax',
      undefined,
      '€130.00'
    ]);
    expect(sections[4].querySelector('strong')?.textContent).toBe(
      'Additional costs on the spot:'
    );
    expect(texts(sections[0].querySelectorAll('td.price'))).toEqual([
      '€100.00',
      '€10.00',
      '€90.00'
    ]);
  });

  it('leaves out the article and on-site sections when empty', () => {
    const sections = Array.from(createCostBreakdown(prices()).children);
    expect(sections).toHaveLength(5);
    expect(sections.some((node) => node.querySelector('strong'))).toBe(false);
  });
});

describe('article deposits and on-site lines', () => {
  const boat = {
    code: 'a',
    name: 'Boat',
    quantity: 2,
    amount: 50,
    deposit: 100,
    on_site: false
  };
  const bike = { ...boat, code: 'b', name: 'Bike', on_site: true };

  it('shows an online deposit with the deposits of the totals', () => {
    const [, deposits, total] = totalsSections(
      prices({ article_costs: [boat], amount_due: 270 })
    );
    expect(texts(deposits.querySelectorAll('td'))).toEqual([
      'Deposit: 2 × Boat',
      '€100.00'
    ]);
    expect(total.querySelector('th')?.textContent).toBe(
      'Total including deposit'
    );
  });

  it('lists a pay-on-site line and its deposit with the costs on site', () => {
    const fragment = createCostBreakdown(
      prices({ article_costs: [bike, { ...bike, deposit: 0 }] })
    );
    const onSite = Array.from(fragment.children).find(
      (node) => node.querySelector('strong') !== null
    )!;
    expect(texts(onSite.querySelectorAll('td'))).toEqual([
      '2 × Bike',
      '€50.00',
      '2 × Bike',
      '€50.00',
      'Deposit: 2 × Bike',
      '€100.00'
    ]);
    expect(fragment.textContent!.match(/Bike/g)).toHaveLength(3);
    expect(articleCostsSection(prices({ article_costs: [bike] }))).toBeNull();
    expect(totalsSections(prices({ article_costs: [bike] }))).toHaveLength(2);
  });
});

describe('createStayCard', () => {
  const house = {
    name: 'Chalet Alpenrose',
    house_type: 'house',
    image_url: 'https://example.com/chalet.jpg'
  } as HouseType;
  const values = {
    arrivalDate: {
      date: '2030-06-03',
      arrival_time_from: '15:00',
      arrival_time_to: '18:00'
    },
    departureDate: { date: '2030-06-10', departure_time: '10:00' },
    persons: 4
  } as unknown as PossibleValues;

  it('shows the house with its photo, the stay and the times', () => {
    const card = createStayCard(house, values);
    expect(card.className).toBe('house-details bu-stay-card');
    expect(card.querySelector('h2')?.textContent).toBe('Booking details');
    expect(card.querySelector('.bu-stay-card-name')?.textContent).toBe(
      'Chalet Alpenrose'
    );
    const img = card.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://example.com/chalet.jpg');
    expect(img.hasAttribute('srcset')).toBe(false);
    expect(img.hasAttribute('sizes')).toBe(false);
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.hasAttribute('loading')).toBe(false);
    expect(card.querySelector('.bu-stay-card-range svg')).not.toBeNull();
    expect(card.querySelector('.bu-stay-card-range')?.textContent).toBe(
      'Mon 3 Jun → Mon 10 Jun'
    );
    const meta = card.querySelectorAll('.bu-stay-card-meta');
    expect(meta[0].textContent).toBe('7 nights4 persons');
    expect(meta[1].textContent).toBe('Arrival 15:00 - 18:00Departure 10:00');
    expect(card.querySelector('.bu-link-button')).toBeNull();
  });

  it('uses responsive variants even without a fallback URL', () => {
    const card = createStayCard(
      {
        ...house,
        image_url: null,
        image_urls: {
          small: 'https://example.com/chalet?size=small&name="chalet"',
          medium: 'https://example.com/chalet?size=medium',
          large: 'https://example.com/chalet?size=large',
          original: 'https://example.com/chalet.jpg'
        }
      },
      values
    );
    const img = card.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe(
      'https://example.com/chalet?size=large'
    );
    expect(img.getAttribute('srcset')).toBe(
      'https://example.com/chalet?size=small&name="chalet" 480w, https://example.com/chalet?size=medium 960w, https://example.com/chalet?size=large 1600w'
    );
    expect(img.getAttribute('sizes')).toBe('72px');
    expect(card.querySelector('.bu-stay-card-placeholder')).toBeNull();
  });

  it('falls back to a placeholder without a photo and hides unknown times', () => {
    const card = createStayCard({ ...house, image_url: null }, {
      ...values,
      arrivalDate: { date: '2030-06-03' },
      departureDate: { date: '2030-06-10' }
    } as unknown as PossibleValues);
    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('.bu-stay-card-placeholder svg')).not.toBeNull();
    expect(card.querySelectorAll('.bu-stay-card-meta')).toHaveLength(1);
  });

  it('takes the times from the price when the dates carry none', () => {
    const card = createStayCard(
      {
        ...house,
        booking_price: {
          total_price: 1,
          arrival_time: '16:00',
          departure_time: '11:00',
          optional_house_costs: []
        }
      },
      {
        ...values,
        arrivalDate: { date: '2030-06-03' },
        departureDate: { date: '2030-06-10' }
      } as unknown as PossibleValues
    );
    expect(card.querySelectorAll('.bu-stay-card-meta')[1].textContent).toBe(
      'Arrival 16:00Departure 11:00'
    );
  });

  it('offers to change the dates when a handler is given', () => {
    const onChangeDates = jest.fn();
    const card = createStayCard(house, values, onChangeDates);
    const link = card.querySelector('.bu-link-button') as HTMLButtonElement;
    expect(link.textContent).toBe('Change dates');
    expect(link.type).toBe('button');
    link.click();
    expect(onChangeDates).toHaveBeenCalledTimes(1);
  });
});

describe('mountCostSummary', () => {
  const request = {
    apiUrl: 'https://api.bukazu.com/graphql',
    locale: 'en',
    portalCode: 'portal',
    objectCode: 'object',
    startsAt: '2025-06-01',
    endsAt: '2025-06-08'
  } as PriceRequest;

  async function settle(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  it('shows loading, then the breakdown, and reports the prices', async () => {
    const result = prices({
      article_costs: [
        {
          code: 'a',
          name: 'Boat',
          quantity: 1,
          amount: 5,
          deposit: 0,
          on_site: false
        }
      ]
    });
    mockFetchPrice.mockResolvedValue(result);
    const container = document.createElement('div');
    const onPrices = jest.fn();

    mountCostSummary(container, request, {
      articles: [article({ code: 'a' })],
      onPrices
    });
    expect(mockFetchPrice).toHaveBeenCalledWith(request);
    expect(container.textContent).toBe('Loading...');

    await settle();
    expect(container.querySelectorAll('.costs-section')).toHaveLength(6);
    expect(onPrices).toHaveBeenCalledWith(result);
  });

  it('works without options', async () => {
    mockFetchPrice.mockResolvedValue(prices());
    const container = document.createElement('div');
    mountCostSummary(container, request);
    await settle();
    expect(container.querySelectorAll('.costs-section')).toHaveLength(5);
  });

  it('shows why an article was refused', async () => {
    mockFetchPrice.mockRejectedValue(
      new ArticleRefusedError('The boat is full', [{ code: 'boat' }])
    );
    const container = document.createElement('div');
    const onPrices = jest.fn();
    const onRefused = jest.fn();
    mountCostSummary(container, request, { onPrices, onRefused });
    await settle();
    expect(onRefused).toHaveBeenCalledWith([{ code: 'boat' }]);
    expect(container.innerHTML).toBe('<div>The boat is full</div>');
    expect(onPrices).toHaveBeenCalledWith(null);
  });

  it('says that the period has no prices', async () => {
    mockFetchPrice.mockRejectedValue(
      new PriceUnavailableError('2027-07-01', '2027-07-08')
    );
    const container = document.createElement('div');
    mountCostSummary(container, request);
    await settle();
    expect(container.textContent).toBe(
      'No prices are available for the selected period.'
    );
  });

  it('shows other errors as text', async () => {
    mockFetchPrice.mockRejectedValue(new Error('Network error'));
    const container = document.createElement('div');
    mountCostSummary(container, request);
    await settle();
    expect(container.textContent).toBe('Error: Network error');
  });

  it('shows an error when the prices cannot be drawn', async () => {
    mockFetchPrice.mockResolvedValue({
      currency: 'EUR',
      total_costs: {}
    });
    const container = document.createElement('div');
    const onPrices = jest.fn();
    mountCostSummary(container, request, { onPrices });
    await settle();
    expect(container.firstElementChild?.tagName).toBe('DIV');
    expect(container.textContent).toMatch(/^TypeError/);
    expect(onPrices).toHaveBeenCalledTimes(1);
    expect(onPrices).toHaveBeenCalledWith(null);
  });

  it('drops a late response once cancelled', async () => {
    const success = deferred<PricesType>();
    const failure = deferred<PricesType>();
    const onPrices = jest.fn();
    const container = document.createElement('div');

    mockFetchPrice.mockReturnValueOnce(success.promise);
    mountCostSummary(container, request, { onPrices })();
    success.resolve(prices());

    mockFetchPrice.mockReturnValueOnce(failure.promise);
    mountCostSummary(container, request, { onPrices })();
    failure.reject(new Error('late'));

    await settle();
    expect(container.textContent).toBe('Loading...');
    expect(onPrices).not.toHaveBeenCalled();
  });

  describe('when the booking changes', () => {
    async function shown(): Promise<HTMLElement> {
      mockFetchPrice.mockResolvedValueOnce(prices());
      const container = document.createElement('div');
      mountCostSummary(container, request);
      await settle();
      return container;
    }

    it('keeps the current costs on screen, busy, until the new ones are in', async () => {
      const container = await shown();
      const old = container.firstElementChild;
      const pending = deferred<PricesType>();
      mockFetchPrice.mockReturnValueOnce(pending.promise);

      mountCostSummary(container, request);
      expect(container.firstElementChild).toBe(old);
      expect(container.textContent).not.toContain('Loading...');
      expect(container.getAttribute('aria-busy')).toBe('true');

      pending.resolve(prices({ rent_price: 200 }));
      await settle();
      expect(container.firstElementChild).not.toBe(old);
      expect(container.hasAttribute('aria-busy')).toBe(false);
      expect(container.querySelector('td.price')?.textContent).toBe('€200.00');
    });

    it('replaces the busy costs with an error when repricing fails', async () => {
      const container = await shown();
      mockFetchPrice.mockRejectedValueOnce(new Error('down'));
      mountCostSummary(container, request);
      await settle();
      expect(container.textContent).toBe('Error: down');
      expect(container.hasAttribute('aria-busy')).toBe(false);
    });

    it('is no longer busy once cancelled', async () => {
      const container = await shown();
      mockFetchPrice.mockReturnValueOnce(new Promise(() => undefined));
      mountCostSummary(container, request)();
      expect(container.hasAttribute('aria-busy')).toBe(false);
      expect(container.querySelector('.costs-section')).not.toBeNull();
    });

    it('shows the loading text again after an error', async () => {
      const container = document.createElement('div');
      mockFetchPrice.mockRejectedValueOnce(new Error('down'));
      mountCostSummary(container, request);
      await settle();
      mockFetchPrice.mockReturnValueOnce(new Promise(() => undefined));
      mountCostSummary(container, request);
      expect(container.textContent).toBe('Loading...');
      expect(container.hasAttribute('aria-busy')).toBe(false);
    });
  });
});
