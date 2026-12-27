import type { HouseType } from '../../../../types';
import type { FormState } from '../../formParts/formState';
import type { PossibleValues } from '../../formParts/form_types';
import {
  mountBookingSummary,
  type BookingSummaryProps
} from '../bookingSummary';
import type { PricesType } from '../cost_types';

const mockCreateStayCard = jest.fn();
const mockMountCostSummary = jest.fn();
const mockUnmountCosts = jest.fn();

jest.mock('../summaryView', () => ({
  createStayCard: (...args: unknown[]) => mockCreateStayCard(...args),
  mountCostSummary: (...args: unknown[]) => mockMountCostSummary(...args)
}));

const house = {
  babies_extra: 1,
  allow_option: true,
  articles: [{ code: 'boat' }]
} as unknown as HouseType;

const values = {
  arrivalDate: { date: '2025-06-01' },
  departureDate: { date: '2025-06-08' },
  costs: { 3: '1' },
  adults: 2,
  children: 1,
  babies: 2,
  discount: 10,
  discount_code: 'CODE10',
  cancel_insurance: '1'
} as unknown as PossibleValues;

const formWith = (changes: Partial<PossibleValues> = {}): FormState => ({
  values: { ...values, ...changes },
  errors: {},
  touched: {},
  setFieldValue: () => undefined
});
const form = formWith();

const config = {
  apiUrl: 'https://api.bukazu.com/graphql',
  locale: 'en',
  portalCode: 'portal',
  objectCode: 'object'
};

let container: HTMLDivElement;

beforeEach(() => {
  jest.clearAllMocks();
  mockCreateStayCard.mockImplementation(
    (_house: unknown, _values: unknown, onChangeDates: () => void) => {
      const card = document.createElement('button');
      card.className = 'stay-card';
      card.addEventListener('click', onChangeDates);
      return card;
    }
  );
  mockMountCostSummary.mockImplementation((node: HTMLElement) => {
    node.textContent = 'costs';
    return mockUnmountCosts;
  });
  container = document.createElement('div');
});

function setup(patch: Partial<BookingSummaryProps> = {}) {
  const props: BookingSummaryProps = {
    house,
    form,
    config,
    currency: 'USD',
    articles: [],
    onChangeDates: jest.fn(),
    onPrices: jest.fn(),
    onRefused: jest.fn(),
    ...patch
  };
  return { props, view: mountBookingSummary(container, props) };
}

describe('mountBookingSummary', () => {
  it('stacks the stay card, booking/option and the costs', () => {
    const { props } = setup();
    const summary = container.querySelector('.bu-summary') as HTMLElement;
    const [stay, option, costs] = Array.from(summary.children) as HTMLElement[];

    expect(stay.style.display).toBe('contents');
    expect(option.querySelectorAll('input[name="is_option"]')).toHaveLength(2);
    expect(costs.textContent).toBe('costs');
    expect(mockCreateStayCard).toHaveBeenCalledWith(
      house,
      values,
      expect.any(Function)
    );
    (stay.querySelector('.stay-card') as HTMLElement).click();
    expect(props.onChangeDates).toHaveBeenCalledTimes(1);
  });

  it('requests the price for the stay and the house articles', () => {
    const articles = [{ code: 'boat', quantity: 1 }] as never;
    setup({ articles });

    expect(mockMountCostSummary).toHaveBeenCalledTimes(1);
    expect(mockMountCostSummary).toHaveBeenCalledWith(
      expect.any(HTMLDivElement),
      {
        ...config,
        startsAt: '2025-06-01',
        endsAt: '2025-06-08',
        persons: 4,
        currency: 'USD',
        costs: values.costs,
        discount: 10,
        discountCode: 'CODE10',
        cancelInsurance: 1,
        articles
      },
      {
        articles: house.articles,
        onPrices: expect.any(Function),
        onRefused: expect.any(Function)
      }
    );
  });

  it('reports to the latest callbacks without refetching', () => {
    const { props, view } = setup();
    const onPrices = jest.fn();
    const onRefused = jest.fn();
    view.update({ ...props, onPrices, onRefused });
    expect(mockMountCostSummary).toHaveBeenCalledTimes(1);

    const options = mockMountCostSummary.mock.calls[0][2];
    const prices = { currency: 'EUR' } as PricesType;
    options.onPrices(prices);
    options.onRefused([{ code: 'boat' }]);
    expect(props.onPrices).not.toHaveBeenCalled();
    expect(onPrices).toHaveBeenCalledWith(prices);
    expect(props.onRefused).not.toHaveBeenCalled();
    expect(onRefused).toHaveBeenCalledWith([{ code: 'boat' }]);
  });

  it('refetches with the new house articles only', () => {
    const { props, view } = setup();
    view.update({ ...props, house: { ...house } });
    expect(mockMountCostSummary).toHaveBeenCalledTimes(1);
    expect(mockCreateStayCard).toHaveBeenCalledTimes(2);

    const articles = [{ code: 'canoe' }] as unknown as HouseType['articles'];
    view.update({ ...props, house: { ...house, articles } });
    expect(mockMountCostSummary).toHaveBeenCalledTimes(2);
    expect(mockMountCostSummary.mock.calls[1][2]).toMatchObject({ articles });
  });

  it('leaves everything alone when other values change', () => {
    const { props, view } = setup();
    view.update({ ...props, form: formWith({ first_name: 'Ada' }) });

    expect(mockMountCostSummary).toHaveBeenCalledTimes(1);
    expect(mockCreateStayCard).toHaveBeenCalledTimes(1);
  });

  it('refetches when the request changes and cleans up', () => {
    const { props, view } = setup();
    view.update({ ...props, form: formWith({ discount: 20 }) });

    expect(mockUnmountCosts).toHaveBeenCalledTimes(1);
    expect(mockMountCostSummary.mock.calls[1][1]).toMatchObject({
      discount: 20
    });

    view.destroy();
    expect(mockUnmountCosts).toHaveBeenCalledTimes(2);
    expect(container.childElementCount).toBe(0);
  });
});
