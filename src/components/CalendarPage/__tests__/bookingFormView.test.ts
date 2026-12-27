import { createBooking } from '../../../_lib/create_booking';
import { redirectTo } from '../../../_lib/navigation';
import { getSessionIdentifier } from '../../../_lib/Tracking';
import {
  createBookingStore,
  mountBookingForm,
  type BookingFormProps
} from '../bookingFormView';

jest.mock('../../../_lib/create_booking', () => ({
  ...jest.requireActual('../../../_lib/create_booking'),
  createBooking: jest.fn()
}));
jest.mock('../../../_lib/navigation', () => ({ redirectTo: jest.fn() }));
jest.mock('../../../_lib/Tracking', () => ({
  ...jest.requireActual('../../../_lib/Tracking'),
  getSessionIdentifier: jest.fn(),
  TrackEvent: jest.fn()
}));
// Has the price of the stay at once.
jest.mock('../Summary/bookingSummary', () => ({
  mountBookingSummary: () => {
    let priced = false;
    return {
      update: ({ onPrices }: { onPrices: (prices: unknown) => void }) => {
        if (priced) return;
        priced = true;
        onPrices({ total_costs: { sub_total: 100 }, currency: 'EUR' });
      },
      destroy: () => undefined
    };
  }
}));

const mockCreate = createBooking as jest.Mock;
const mockSession = getSessionIdentifier as jest.Mock;
const day = (date: string) => ({ date }) as never;

const start = {
  house: {
    code: 'HOUSE1',
    house_type: 'house',
    persons: 4,
    babies_extra: 0,
    discounts: '',
    booking_price: { optional_house_costs: [] }
  },
  outdated: false,
  portalSite: {
    options: {
      bookingFields: [
        { id: 'first_name', label: 'First name', required: true, type: 'text' }
      ]
    },
    bookingFormConfiguration: {}
  },
  config: {
    apiUrl: 'https://api.test',
    locale: 'en',
    portalCode: 'TEST',
    objectCode: 'HOUSE1'
  },
  currency: undefined,
  booking: {
    arrivalDate: day('2027-07-01'),
    departureDate: day('2027-07-08'),
    persons: 2
  },
  dispatch: jest.fn(),
  pitch: null
} as unknown as BookingFormProps;

let container: HTMLElement;
let view: ReturnType<typeof mountBookingForm>;
const find = <E extends HTMLElement>(selector: string) =>
  container.querySelector<E>(selector)!;
const sheetOpen = () => find('.form-sum').classList.contains('bu-open');
const openSheet = () => find('.bu-form-bar-total').click();
const nameField = () => find<HTMLInputElement>('[name="first_name"]');

function enterName(name: string) {
  nameField().value = name;
  nameField().dispatchEvent(new Event('input', { bubbles: true }));
}

/** Sends the form past the checks of the browser. */
async function submit() {
  find('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.mockReset().mockReturnValue('session-1');
  mockCreate.mockReset().mockResolvedValue({ booking_nr: 'B1' });
  (window as { __localeId__?: string }).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.append(container);
  view = mountBookingForm(container, {
    ...start,
    store: createBookingStore(start)
  });
  enterName('Jane');
});

afterEach(() => {
  view.destroy();
  container.remove();
});

describe('mountBookingForm', () => {
  it('books what the guest entered', async () => {
    await submit();
    expect(mockCreate.mock.calls[0][0].payload).toMatchObject({
      object_code: 'HOUSE1',
      starts_at: '2027-07-01',
      ends_at: '2027-07-08',
      adults: 2,
      first_name: 'Jane',
      session_identifier: 'session-1'
    });
  });

  it('shows an error while preparing the booking and can be sent again', async () => {
    mockSession.mockImplementationOnce(() => {
      throw new URIError('URI malformed');
    });
    await submit();
    expect(mockCreate).not.toHaveBeenCalled();
    expect(find('dialog[open]').textContent).toContain('URI malformed');
    expect(find('.return-message')).toBeNull();
    expect(find<HTMLButtonElement>('.bu-calendar-button').disabled).toBe(false);

    await submit();
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('books once, also when the guest closes the confirmation', async () => {
    await submit();
    find('dialog[open] .bukazu-modal-footer button').click();
    expect(find('dialog[open]')).toBeNull();
    expect(find<HTMLButtonElement>('.bu-calendar-button').disabled).toBe(true);
    expect(find<HTMLButtonElement>('.bu-form-bar-submit').disabled).toBe(true);

    await submit();
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('opens the payment page when the site took the portal off the page', async () => {
    const showModal = jest.spyOn(HTMLDialogElement.prototype, 'showModal');
    mockCreate.mockResolvedValue({
      redirect_to_payment: true,
      payment_url: 'https://pay.test/1'
    });
    container.remove();
    await submit();
    expect(redirectTo).toHaveBeenCalledWith('https://pay.test/1');
    expect(showModal).not.toHaveBeenCalled();
    showModal.mockRestore();
  });

  describe('with the summary sheet open (phones)', () => {
    beforeEach(() => {
      openSheet();
      expect(sheetOpen()).toBe(true);
    });

    it('closes the sheet and shows the first error', async () => {
      enterName('');
      const scrolled: Element[] = [];
      Element.prototype.scrollIntoView = function () {
        scrolled.push(this);
      };
      await submit();
      expect(mockCreate).not.toHaveBeenCalled();
      expect(sheetOpen()).toBe(false);
      expect(scrolled).toEqual([find('.form-content .error-message')]);
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    });

    it('works without scrolling', async () => {
      enterName('');
      await submit();
      expect(sheetOpen()).toBe(false);
    });

    it('closes the sheet for a field the browser rejects', () => {
      nameField().dispatchEvent(new Event('invalid'));
      expect(sheetOpen()).toBe(false);
    });
  });
});
