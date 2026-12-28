import { mountMapView, type MapView } from '../mapView';
import {
  CampingMapError,
  fetchCampingMap,
  fetchMapAvailability
} from '../../../_lib/camping_map';

jest.mock('../../../_lib/camping_map', () => ({
  ...jest.requireActual('../../../_lib/camping_map'),
  fetchCampingMap: jest.fn(),
  fetchMapAvailability: jest.fn()
}));

const loadMap = fetchCampingMap as jest.Mock;
const loadAvailability = fetchMapAvailability as jest.Mock;
const config = { apiUrl: 'https://api.test', portalCode: 'P', locale: 'en' };

const spot = (id: string, instance: number | null) => ({
  id,
  object_code: `H-${id}`,
  instance_id: instance,
  x: 10,
  y: 20,
  name: `Pitch ${id}`,
  house_type: 'camping_place'
});
const map = {
  location_id: 7,
  name: 'Camping',
  image_url: 'https://api.test/map.png',
  spots: [spot('a', 3), spot('b', null)]
};
const free = [
  {
    id: 'a',
    available: true,
    price: { total_price: 84, currency: 'EUR' }
  },
  { id: 'b', available: false, price: null }
];

const flush = () => new Promise((resolve) => setTimeout(resolve));

let container: HTMLElement;
const onBook = jest.fn();
const mount = () =>
  mountMapView(container, { config, objectCode: 'H-a', onBook });

const find = <T extends Element>(selector: string) =>
  container.querySelector(selector) as T;
const status = () => find('.bu-map-status').textContent;
const detail = () => find('.bu-map-detail').textContent;
const markers = () =>
  Array.from(
    container.querySelectorAll<HTMLButtonElement>('button.bu-map-spot')
  );

function choose(name: string, value: string): void {
  const control = find<HTMLInputElement>(`[name="${name}"]`);
  control.value = value;
  control.dispatchEvent(new Event('change', { bubbles: true }));
}

async function chooseStay(): Promise<void> {
  choose('arrival', '2027-07-01');
  choose('departure', '2027-07-08');
  await flush();
}

beforeEach(() => {
  jest.clearAllMocks();
  // Today decides which typed dates are whole, so the fixed stays below stay
  // in the future. Only the clock is faked; flush still needs real timers.
  jest.useFakeTimers({
    now: new Date(2026, 11, 1, 12),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'nextTick',
      'queueMicrotask'
    ]
  });
  container = document.createElement('div');
  loadMap.mockResolvedValue(map);
  loadAvailability.mockResolvedValue(free);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('mountMapView', () => {
  it('shows the map with its pitches and asks for dates', async () => {
    mount();
    expect(status()).toBe('Loading…');
    await flush();

    expect(find<HTMLImageElement>('img').src).toBe(map.image_url);
    expect(markers()).toHaveLength(2);
    expect(markers()[0].style.left).toBe('10%');
    expect(markers()[0].style.top).toBe('20%');
    expect(markers()[0].getAttribute('aria-label')).toBe('Pitch a');
    expect(markers()[0].dataset.state).toBe('unknown');
    expect(status()).toBe('Choose your arrival and departure date.');
    expect(detail()).toBe('');
    expect(loadAvailability).not.toHaveBeenCalled();

    markers()[0].click();
    expect(detail()).toBe('Pitch aChoose your arrival and departure date.');
  });

  it('marks free and taken pitches and books a free one', async () => {
    mount();
    await flush();
    await chooseStay();

    expect(loadAvailability).toHaveBeenLastCalledWith(config, 7, {
      arrival: '2027-07-01',
      departure: '2027-07-08',
      persons: 2,
      currency: undefined
    });
    expect(status()).toBe('Pitches free: 1');
    expect(markers().map((marker) => marker.dataset.state)).toEqual([
      'free',
      'booked'
    ]);
    expect(markers()[1].getAttribute('title')).toBe('Pitch b: not available');

    markers()[1].click();
    expect(detail()).toBe('Pitch bNot available for these dates.');

    markers()[0].click();
    expect(markers()[0].getAttribute('aria-pressed')).toBe('true');
    expect(detail()).toContain('84');
    find<HTMLButtonElement>('.bu-map-book').click();
    expect(onBook).toHaveBeenCalledWith({
      objectCode: 'H-a',
      instanceId: 3,
      name: 'Pitch a',
      houseType: 'camping_place',
      arrival: '2027-07-01',
      departure: '2027-07-08',
      persons: 2
    });
  });

  it('prices a large group', async () => {
    mount();
    await flush();
    await chooseStay();
    choose('persons', '18');
    await flush();
    expect(loadAvailability).toHaveBeenLastCalledWith(
      config,
      7,
      expect.objectContaining({ persons: 18 })
    );
  });

  it('says when nothing is free', async () => {
    loadAvailability.mockResolvedValue([]);
    mount();
    await flush();
    await chooseStay();

    expect(status()).toContain('No pitches are free');
    markers()[0].click();
    expect(detail()).toBe('Pitch aNot available for these dates.');
  });

  it('drops a departure that is not after the new arrival', async () => {
    mount();
    await flush();
    await chooseStay();
    choose('arrival', '2027-07-08');

    const departure = find<HTMLInputElement>('[name="departure"]');
    expect(departure.value).toBe('');
    expect(departure.min).toBe('2027-07-09');
    expect(status()).toBe('Choose your arrival and departure date.');
    expect(markers()[0].dataset.state).toBe('unknown');
  });

  it('keeps a departure whose year is still being typed', async () => {
    mount();
    await flush();
    await chooseStay();
    expect(loadAvailability).toHaveBeenCalledTimes(1);

    // Chrome fires change for each segment: typing 2 into the year gives 0002.
    choose('departure', '0002-07-10');
    await flush();
    const departure = find<HTMLInputElement>('[name="departure"]');
    expect(departure.value).toBe('0002-07-10');
    expect(loadAvailability).toHaveBeenCalledTimes(1);
    expect(markers()[0].dataset.state).toBe('unknown');

    choose('departure', '2027-07-10');
    await flush();
    expect(loadAvailability).toHaveBeenCalledTimes(2);
    expect(loadAvailability).toHaveBeenLastCalledWith(
      config,
      7,
      expect.objectContaining({ departure: '2027-07-10' })
    );
  });

  it('keeps a departure whose day is still being typed', async () => {
    mount();
    await flush();
    choose('arrival', '2027-07-10');
    choose('departure', '2027-07-20');
    await flush();
    expect(loadAvailability).toHaveBeenCalledTimes(1);

    // Typing 15 into the day gives 01 first, which is before the arrival.
    const departure = find<HTMLInputElement>('[name="departure"]');
    choose('departure', '2027-07-01');
    await flush();
    expect(departure.value).toBe('2027-07-01');
    expect(loadAvailability).toHaveBeenCalledTimes(1);

    // A departure on the arrival day is not a stay either.
    choose('departure', '2027-07-10');
    await flush();
    expect(loadAvailability).toHaveBeenCalledTimes(1);

    choose('departure', '2027-07-15');
    await flush();
    expect(loadAvailability).toHaveBeenLastCalledWith(
      config,
      7,
      expect.objectContaining({
        arrival: '2027-07-10',
        departure: '2027-07-15'
      })
    );
  });

  it('takes the old price away when the arrival is in the past', async () => {
    mount();
    await flush();
    await chooseStay();
    markers()[0].click();
    expect(find('.bu-map-book')).not.toBeNull();

    choose('arrival', '2026-11-30');
    choose('persons', '5');
    await flush();
    expect(find('.bu-map-book')).toBeNull();
    expect(detail()).toBe('Pitch aChoose your arrival and departure date.');
    expect(status()).toBe('Choose your arrival and departure date.');
    expect(loadAvailability).toHaveBeenCalledTimes(1);

    choose('arrival', '2027-07-01');
    await flush();
    expect(find('.bu-map-book')).not.toBeNull();
    expect(loadAvailability).toHaveBeenLastCalledWith(
      config,
      7,
      expect.objectContaining({ arrival: '2027-07-01', persons: 5 })
    );
  });

  it('leaves the departure alone while the arrival year is typed', async () => {
    const view = mount();
    await flush();
    await chooseStay();

    choose('arrival', '0002-07-01');
    const departure = find<HTMLInputElement>('[name="departure"]');
    expect(departure.min).toBe('2027-07-02');
    expect(departure.value).toBe('2027-07-08');
    expect(loadAvailability).toHaveBeenCalledTimes(1);

    // A refresh in the meantime does not ask for the half-typed stay.
    view.refresh();
    await flush();
    expect(loadAvailability).toHaveBeenCalledTimes(1);
    expect(status()).toBe('Choose your arrival and departure date.');
  });

  it('asks again for other persons, another currency and a refresh', async () => {
    const view = mount();
    await flush();
    await chooseStay();

    choose('persons', '4');
    await flush();
    view.setCurrency('GBP');
    view.setCurrency('GBP');
    await flush();
    view.refresh();
    await flush();

    expect(loadAvailability).toHaveBeenCalledTimes(4);
    expect(loadAvailability).toHaveBeenLastCalledWith(config, 7, {
      arrival: '2027-07-01',
      departure: '2027-07-08',
      persons: 4,
      currency: 'GBP'
    });
  });

  it('shows that it is loading for a picked pitch', async () => {
    mount();
    await flush();
    markers()[0].click();
    loadAvailability.mockReturnValue(new Promise(() => undefined));
    await chooseStay();

    expect(detail()).toBe('Pitch aLoading…');
  });

  it('uses dates and currency chosen before the map arrived', async () => {
    const view = mount();
    choose('arrival', '2027-07-01');
    choose('departure', '2027-07-08');
    view.setCurrency('GBP');
    await flush();

    expect(loadAvailability).toHaveBeenCalledTimes(1);
    expect(markers()[0].dataset.state).toBe('free');
  });

  it('keeps the form from reloading the page', async () => {
    mount();
    const submit = new Event('submit', { cancelable: true });
    find('form').dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true);
  });

  it('only shows the latest answer', async () => {
    let answer: (value: unknown) => void = () => undefined;
    let refuse: (error: unknown) => void = () => undefined;
    mount();
    await flush();
    loadAvailability
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      .mockReturnValueOnce(new Promise((_, reject) => (refuse = reject)))
      .mockResolvedValue(free);
    await chooseStay();
    choose('persons', '3');
    choose('persons', '4');
    await flush();
    answer([]);
    refuse(new Error('late'));
    await flush();

    expect(status()).toBe('Pitches free: 1');
  });

  it('reports a failed availability request', async () => {
    loadAvailability.mockRejectedValue(new CampingMapError(500));
    mount();
    await flush();
    await chooseStay();

    expect(status()).toBe(
      'Oops, something went wrong, please try again later.'
    );
    expect(find('.bu-map-status').classList).toContain('bukazu-error-message');

    // The picked pitch says so too, instead of loading forever.
    markers()[0].click();
    expect(detail()).toBe(
      'Pitch aOops, something went wrong, please try again later.'
    );
  });

  it('shows the failure on a pitch picked before the request failed', async () => {
    let reject: (error: Error) => void = () => undefined;
    loadAvailability.mockReturnValue(
      new Promise((_, rejectWith) => {
        reject = rejectWith;
      })
    );
    mount();
    await flush();
    markers()[0].click();
    choose('arrival', '2027-07-01');
    choose('departure', '2027-07-08');
    expect(detail()).toBe('Pitch aLoading…');

    reject(new CampingMapError(500));
    await flush();
    expect(detail()).toBe(
      'Pitch aOops, something went wrong, please try again later.'
    );

    // Asking again clears the failure while it loads.
    loadAvailability.mockResolvedValue(free);
    choose('persons', '3');
    expect(detail()).toBe('Pitch aLoading…');
    await flush();
    expect(detail()).toContain('84');
  });

  it('says when the site has no map', async () => {
    loadMap.mockRejectedValue(new CampingMapError(404));
    mount();
    await flush();

    expect(status()).toBe('There is no map for this site.');
  });

  it('loads the map again on a refresh after it failed', async () => {
    loadMap.mockRejectedValueOnce(new Error('offline'));
    const view = mount();
    await flush();
    expect(markers()).toHaveLength(0);

    view.refresh();
    await flush();
    expect(markers()).toHaveLength(2);
    expect(status()).toBe('Choose your arrival and departure date.');

    // From here on only the availability is asked again.
    view.refresh();
    await flush();
    expect(loadMap).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a date', () => choose('arrival', '2027-07-01')],
    ['the persons', () => choose('persons', '4')],
    ['the currency', (view: MapView) => view.setCurrency('GBP')]
  ])(
    'loads a map that failed again after a change of %s',
    async (_, change) => {
      loadMap.mockRejectedValueOnce(new Error('offline'));
      const view = mount();
      await flush();

      change(view);
      // Already on its way, so another change does not ask for it again.
      view.setCurrency('USD');
      expect(status()).toBe('Loading…');
      await flush();

      expect(loadMap).toHaveBeenCalledTimes(2);
      expect(markers()).toHaveLength(2);
      expect(status()).toBe('Choose your arrival and departure date.');
    }
  );

  it('ignores answers after it is removed', async () => {
    mount().destroy();
    await flush();
    expect(container.childNodes).toHaveLength(0);

    loadMap.mockRejectedValue(new Error('late'));
    mount().destroy();
    await flush();
    expect(container.childNodes).toHaveLength(0);

    loadMap.mockResolvedValue(map);
    const view = mount();
    await flush();
    await chooseStay();
    loadAvailability.mockResolvedValueOnce(free);
    view.refresh();
    view.destroy();
    await flush();
    loadAvailability.mockRejectedValueOnce(new Error('late'));
    view.refresh();
    view.destroy();
    await flush();
    expect(container.childNodes).toHaveLength(0);
  });
});

describe('mountMapView in place of an earlier map', () => {
  beforeEach(() => {
    loadMap.mockResolvedValue(map);
    loadAvailability.mockResolvedValue(free);
    container = document.body.appendChild(document.createElement('div'));
  });
  afterEach(() => container.remove());

  const value = (name: string) =>
    find<HTMLInputElement>(`[name="${name}"]`).value;

  it('starts with its dates, persons and pitch', async () => {
    const first = mount();
    await flush();
    await chooseStay();
    choose('persons', '4');
    markers()[0].click();
    first.destroy();

    // Also when it is replaced again before the map is in.
    mount().destroy();
    const last = mount();
    await flush();
    await flush();
    expect(value('arrival')).toBe('2027-07-01');
    expect(value('departure')).toBe('2027-07-08');
    expect(value('persons')).toBe('4');
    expect(find<HTMLInputElement>('[name="departure"]').min).toBe('2027-07-02');
    expect(markers()[0].getAttribute('aria-pressed')).toBe('true');
    expect(detail()).toContain('84');
    last.destroy();
  });

  it('starts empty for another map', async () => {
    const first = mount();
    await flush();
    await chooseStay();
    first.destroy();

    mountMapView(container, { config, objectCode: 'H-b', onBook });
    expect(value('arrival')).toBe('');
    expect(value('persons')).toBe('2');
  });
});
