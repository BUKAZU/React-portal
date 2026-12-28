import {
  ArticleApiError,
  fetchArticles,
  fetchOrder,
  startPayment
} from '../../../_lib/articles';
import { redirectTo } from '../../../_lib/navigation';
import {
  createStatusView,
  orderState,
  POLL_INTERVAL,
  POLL_LIMIT
} from '../statusView';
import {
  article,
  config,
  deferred,
  flush,
  order
} from '../../../__mocks__/articleFixtures';

jest.mock('../../../_lib/articles', () => ({
  ...jest.requireActual('../../../_lib/articles'),
  fetchArticles: jest.fn(),
  fetchOrder: jest.fn(),
  startPayment: jest.fn()
}));
jest.mock('../../../_lib/navigation', () => ({ redirectTo: jest.fn() }));

const list = fetchArticles as jest.Mock;
const read = fetchOrder as jest.Mock;
const pay = startPayment as jest.Mock;
const pending = order({ status: 'pending_payment', balance_due: '25' });

function create(isActive = () => true) {
  const onDone = jest.fn();
  const view = createStatusView({ config, isActive, token: 'tok', onDone });
  const payButton = () =>
    view.querySelector('.bu-article-order') as HTMLButtonElement;
  return { view, payButton, onDone };
}

async function tick() {
  jest.advanceTimersByTime(POLL_INTERVAL);
  await flush();
}

describe('order status view', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    list.mockResolvedValue([article({ time_zone: 'UTC' })]);
    read.mockResolvedValue(order());
  });
  afterEach(() => jest.useRealTimers());

  it('maps statuses', () => {
    expect(
      [
        'draft',
        'pending_payment',
        'unfulfillable',
        'cancelled',
        'expired',
        'completed'
      ].map(orderState)
    ).toEqual([
      'pending',
      'pending',
      'unfulfillable',
      'cancelled',
      'cancelled',
      'confirmed'
    ]);
  });

  it("shows the order with times in the article's zone", async () => {
    const { view, onDone } = create();
    await flush();
    expect(view.textContent).toContain('Your order is confirmed');
    expect(view.textContent).toContain('08:00 – 10:00');
    (view.querySelector('.bu-link-button') as HTMLButtonElement).click();
    expect(onDone).toHaveBeenCalled();
  });

  it('shows times as sent without a zone, and lines without a period', async () => {
    list.mockRejectedValue(new Error('x'));
    const [line] = order().lines;
    read.mockResolvedValue(
      order({
        lines: [line, { ...line, starts_at: null, ends_at: null }]
      })
    );
    const { view } = create();
    await flush();
    expect(view.textContent).toContain('10:00 – 12:00');
    expect(view.querySelectorAll('br')).toHaveLength(1);
  });

  it('marks on-site lines and splits the deposit over both totals', async () => {
    const [line] = order().lines;
    const held = {
      ...line,
      name: 'Deposit: Boat',
      line_type: 'deposit' as const,
      sub_total: '50',
      starts_at: null,
      ends_at: null
    };
    read.mockResolvedValue(
      order({
        total: '75',
        deposit_total: '100',
        on_site_total: '75',
        lines: [
          line,
          held,
          { ...line, on_site: true },
          { ...held, on_site: true }
        ]
      })
    );
    const { view } = create();
    await flush();
    const rows = Array.from(view.querySelectorAll('.bu-article-total'));
    expect(
      rows.map((row) => row.querySelector('.bu-article-muted')?.textContent)
    ).toEqual([
      undefined,
      undefined,
      'To pay on site',
      'To pay on site',
      undefined,
      undefined,
      undefined,
      undefined
    ]);
    expect(rows.slice(4).map((row) => row.textContent)).toEqual([
      'Total to pay online€75.00',
      'Of which deposit€50.00',
      'To pay on site€75.00',
      'Of which deposit€50.00'
    ]);
  });

  it('shows only the total without a deposit or on-site amount', async () => {
    const { view } = create();
    await flush();
    const rows = view.querySelectorAll('.bu-article-total');
    expect(rows).toHaveLength(2);
    expect(rows[1].textContent).toBe('Total (incl. VAT)€25.00');
  });

  it('polls a pending order until it is confirmed', async () => {
    read.mockResolvedValueOnce(pending).mockResolvedValueOnce(pending);
    const { view } = create();
    await flush();
    expect(view.textContent).toContain('Waiting for your payment');
    await tick();
    await tick();
    expect(view.textContent).toContain('Your order is confirmed');
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('stops polling after the limit', async () => {
    read.mockResolvedValue(pending);
    create();
    await flush();
    for (let i = 0; i < POLL_LIMIT + 3; i += 1) await tick();
    expect(read).toHaveBeenCalledTimes(POLL_LIMIT + 1);
  });

  it('lets the guest pay again', async () => {
    read.mockResolvedValue(pending);
    pay
      .mockRejectedValueOnce(new ArticleApiError(400, 'Bad domain'))
      .mockResolvedValue('https://pay.test');
    const { view, payButton } = create();
    await flush();
    payButton().click();
    await flush();
    expect(view.textContent).toContain('Bad domain');
    payButton().click();
    await flush();
    expect(redirectTo).toHaveBeenCalledWith('https://pay.test');
  });

  it.each(['resolve', 'reject'] as const)(
    'does not act on a payment that would %s after leaving',
    async (outcome) => {
      read.mockResolvedValue(pending);
      const answer = deferred<string>();
      pay.mockReturnValue(answer.promise);
      let active = true;
      const { view, payButton } = create(() => active);
      await flush();
      payButton().click();
      active = false;
      answer[outcome]('https://pay.test');
      await flush();
      expect(redirectTo).not.toHaveBeenCalled();
      expect(view.textContent).toContain('Waiting for your payment');
    }
  );

  it('shows a load error', async () => {
    read.mockRejectedValue(new Error('x'));
    const { view } = create();
    await flush();
    expect(view.querySelector('[role=alert]')).not.toBeNull();
  });

  it('stops once the view is gone', async () => {
    let active = true;
    read.mockResolvedValue(pending);
    create(() => active);
    await flush();
    active = false;
    await tick();
    expect(read).toHaveBeenCalledTimes(1);

    const stale = create(() => false);
    await flush();
    read.mockRejectedValue(new Error('x'));
    const failed = create(() => false);
    await flush();
    expect(stale.view.textContent).toBe('Loading…');
    expect(failed.view.textContent).toBe('Loading…');
  });
});
