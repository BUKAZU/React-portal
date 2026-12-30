import { mountMapView, type MapView } from '../mapView';
import {
  CampingMapError,
  fetchCampingMap,
  fetchMapAvailability
} from '../../../_lib/camping_map';
import { loadMap3d } from '../../../_lib/map3d_loader';
import { reportError } from '../../../_lib/sentry';
import type { Map3dOptions } from '../map3d';
import {
  mountPitchCalendar,
  type PitchCalendarOptions
} from '../pitchCalendarView';

jest.mock('../pitchCalendarView', () => ({ mountPitchCalendar: jest.fn() }));
jest.mock('../../../_lib/map3d_loader', () => ({ loadMap3d: jest.fn() }));
jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));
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

describe('mountMapView for a site with a 3D model', () => {
  const load3d = loadMap3d as jest.Mock;
  const mountMap3d = jest.fn();
  const view3d = { show: jest.fn(), zoom: jest.fn(), destroy: jest.fn() };
  const options = () => mountMap3d.mock.lastCall![1] as Map3dOptions;
  const is3d = () => container.querySelector('.stage') !== null;
  const tools = () => find<HTMLElement>('.bu-map-tools');
  const [zoomIn, zoomOut, toggle] = [0, 1, 2].map(
    (index) => () => tools().querySelectorAll('button')[index]
  );
  let view: MapView;

  beforeEach(() => {
    loadMap.mockResolvedValue({
      ...map,
      model_url: 'https://api.test/map.glb'
    });
    load3d.mockResolvedValue({ mountMap3d });
    mountMap3d.mockImplementation(
      async (host: HTMLElement, { markers: moved }: Map3dOptions) => {
        const stage = document.createElement('div');
        stage.className = 'stage';
        moved.forEach((marker) => {
          marker.style.left = '1px';
          stage.append(marker);
        });
        host.replaceChildren(stage);
        return view3d;
      }
    );
    container = document.body.appendChild(document.createElement('div'));
  });
  afterEach(() => {
    view.destroy();
    container.remove();
  });

  it('shows the flat map until the 3D one is there', async () => {
    let loaded: (value: unknown) => void = () => undefined;
    load3d.mockReturnValue(new Promise((resolve) => (loaded = resolve)));
    view = mount();
    await flush();
    expect(find('img')).not.toBeNull();
    expect(tools().hidden).toBe(true);

    loaded({ mountMap3d });
    await flush();
    expect(is3d()).toBe(true);
    expect(find('img')).toBeNull();
    expect(markers()).toHaveLength(2);
    expect(options().modelUrl).toBe('https://api.test/map.glb');
    expect(tools().hidden).toBe(false);
    expect(toggle().textContent).toBe('Show flat map');
  });

  it('shows the availability and the picked pitch in 3D', async () => {
    view = mount();
    await flush();
    await chooseStay();
    options().onPick(options().spots[0]);

    expect(detail()).toContain('84');
    const [state, selected] = view3d.show.mock.lastCall!;
    expect(options().spots.map(state)).toEqual(['free', 'booked']);
    expect(selected).toBe(options().spots[0]);
  });

  it('zooms, and explains how to take hold of the map', async () => {
    view = mount();
    await flush();
    expect(zoomIn().getAttribute('aria-label')).toBe('Zoom in');
    zoomIn().click();
    expect(view3d.zoom.mock.lastCall![0]).toBeLessThan(1);
    zoomOut().click();
    expect(view3d.zoom.mock.lastCall![0]).toBeGreaterThan(1);

    const hint = find<HTMLElement>('.bu-map-hint');
    expect(hint.textContent).toBe('Press the map to turn and zoom it.');
    options().onActive(true);
    expect(hint.style.visibility).toBe('hidden');
    options().onActive(false);
    expect(hint.style.visibility).toBe('');
  });

  it('goes back to the flat map and remembers that', async () => {
    view = mount();
    await flush();
    toggle().click();
    expect(view3d.destroy).toHaveBeenCalledTimes(1);
    expect(is3d()).toBe(false);
    expect(find('img')).not.toBeNull();
    expect(markers()[0].style.left).toBe('10%');
    expect(toggle().textContent).toBe('Show 3D map');
    expect(zoomIn().hidden).toBe(true);
    zoomIn().click();
    expect(view3d.zoom).not.toHaveBeenCalled();

    view.destroy();
    view = mount();
    await flush();
    expect(is3d()).toBe(false);
    expect(tools().hidden).toBe(false);

    mountMap3d.mockClear();
    toggle().click();
    // Already on its way.
    toggle().click();
    await flush();
    expect(mountMap3d).toHaveBeenCalledTimes(1);
    expect(is3d()).toBe(true);
  });

  it('keeps the flat map when the 3D one does not load', async () => {
    const error = new Error('no WebGL');
    mountMap3d.mockRejectedValue(error);
    view = mount();
    await flush();
    expect(reportError).toHaveBeenCalledWith(error);
    expect(find('img')).not.toBeNull();
    expect(tools().hidden).toBe(true);
    markers()[0].click();
    expect(detail()).toContain('Pitch a');
  });

  it('returns to the flat map when the browser drops the 3D one', async () => {
    view = mount();
    await flush();
    await chooseStay();
    options().onLost();
    expect(view3d.destroy).toHaveBeenCalledTimes(1);
    expect(find('img')).not.toBeNull();
    expect(markers()[0].dataset.state).toBe('free');
    expect(tools().hidden).toBe(true);
  });

  it('ignores a 3D map that comes in after it is removed', async () => {
    let loaded: (value: unknown) => void = () => undefined;
    let mounted: (value: unknown) => void = () => undefined;
    let refuse: (error: Error) => void = () => undefined;
    load3d.mockReturnValueOnce(new Promise((resolve) => (loaded = resolve)));
    view = mount();
    await flush();
    view.destroy();
    loaded({ mountMap3d });
    await flush();
    expect(mountMap3d).not.toHaveBeenCalled();

    mountMap3d.mockReturnValueOnce(
      new Promise((resolve) => (mounted = resolve))
    );
    view = mount();
    await flush();
    view.destroy();
    mounted(view3d);
    await flush();
    expect(view3d.destroy).toHaveBeenCalledTimes(1);

    mountMap3d.mockReturnValueOnce(
      new Promise((_, reject) => (refuse = reject))
    );
    view = mount();
    await flush();
    view.destroy();
    refuse(new Error('late'));
    await flush();
    expect(reportError).not.toHaveBeenCalled();
    expect(container.childNodes).toHaveLength(0);
  });
});

describe('mountMapView with filters and a calendar', () => {
  const mountCalendar = mountPitchCalendar as jest.Mock;
  const calendar = { setDates: jest.fn(), destroy: jest.fn() };
  const calendarOptions = () =>
    mountCalendar.mock.lastCall![1] as PitchCalendarOptions;
  const power = { id: 1, name: 'Electricity', value: 'y' };
  const box = () => find<HTMLElement>('.bu-map-calendar');
  const toggle = () => box().querySelector('button')!;
  const note = () => find('.bu-map-note').textContent;
  const shown = () => markers().filter((marker) => !marker.hidden);
  let view: MapView;

  function filterOn(name: string): void {
    const label = Array.from(
      container.querySelectorAll<HTMLElement>('.bu-map-filters label')
    ).find((node) => node.textContent === name)!;
    label.querySelector('input')!.click();
  }

  beforeEach(() => {
    mountCalendar.mockReturnValue(calendar);
    // a and c are pitches of the same accommodation.
    loadMap.mockResolvedValue({
      ...map,
      spots: [...map.spots, { ...spot('c', 4), object_code: 'H-a' }],
      accommodations: [
        { object_code: 'H-a', name: 'Comfort', properties: [power] },
        { object_code: 'H-b', name: 'Cabin', properties: [] }
      ]
    });
    loadAvailability.mockResolvedValue([
      free[0],
      free[1],
      { id: 'c', available: false, price: null }
    ]);
    container = document.body.appendChild(document.createElement('div'));
  });
  afterEach(() => {
    view.destroy();
    container.remove();
  });

  it('shows and counts the pitches that fit', async () => {
    view = mount();
    await flush();
    await chooseStay();
    expect(shown()).toHaveLength(3);

    filterOn('Cabin');
    expect(shown().map((marker) => marker.title)).toEqual([
      'Pitch b: not available'
    ]);
    expect(status()).toBe(
      'No pitches that match your filters are free for these dates. Other pitches are.'
    );
    filterOn('Electricity');
    expect(status()).toBe('No pitches match your filters.');
    filterOn('Cabin');
    expect(shown()).toHaveLength(2);
    expect(status()).toBe('Pitches free: 1');
    // The answer of the server still holds.
    expect(loadAvailability).toHaveBeenCalledTimes(1);
  });

  it('filters before there are dates', async () => {
    view = mount();
    await flush();
    filterOn('Cabin');
    expect(status()).toBe('Choose your arrival and departure date.');
    filterOn('Electricity');
    expect(status()).toBe('No pitches match your filters.');
  });

  it('keeps saying that it loads when a filter changes meanwhile', async () => {
    view = mount();
    await flush();
    choose('arrival', '2027-07-01');
    choose('departure', '2027-07-08');
    filterOn('Cabin');
    expect(status()).toBe('Loading…');
  });

  it('lets go of a pitch that no longer fits', async () => {
    view = mount();
    await flush();
    markers()[0].click();
    filterOn('Electricity');
    expect(detail()).toContain('Pitch a');
    filterOn('Cabin');
    expect(detail()).toBe('');
    expect(box().hidden).toBe(true);
  });

  it('tells how many other pitches of the type are free', async () => {
    view = mount();
    await flush();
    await chooseStay();
    markers()[2].click();
    expect(detail()).toBe(
      'Pitch cNot available for these dates.Other free pitches of this type: 1'
    );
  });

  it('opens the calendar of the picked pitch', async () => {
    view = mount();
    await flush();
    expect(box().hidden).toBe(true);
    markers()[0].click();
    expect(box().hidden).toBe(false);
    expect(toggle().textContent).toBe('Show calendar');
    expect(mountCalendar).not.toHaveBeenCalled();

    toggle().click();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(calendarOptions()).toMatchObject({
      config,
      objectCode: 'H-a',
      dates: { arrival: '', departure: '' }
    });
    expect(note()).toContain('whether Pitch a is free');

    // The other pitch of this accommodation has the same calendar.
    markers()[2].click();
    expect(mountCalendar).toHaveBeenCalledTimes(1);
    expect(note()).toContain('whether Pitch c is free');

    // The only pitch of its accommodation: the calendar is its own.
    markers()[1].click();
    expect(calendar.destroy).toHaveBeenCalledTimes(1);
    expect(calendarOptions().objectCode).toBe('H-b');
    expect(note()).toBe('');

    toggle().click();
    expect(calendar.destroy).toHaveBeenCalledTimes(2);
    expect(toggle().textContent).toBe('Show calendar');
  });

  it('takes the dates of the calendar, and gives it those of the form', async () => {
    view = mount();
    await flush();
    markers()[0].click();
    toggle().click();
    calendarOptions().onChoose({ arrival: '2027-07-01', departure: '' });
    const departure = find<HTMLInputElement>('[name="departure"]');
    expect(departure.min).toBe('2027-07-02');
    expect(status()).toBe('Choose your arrival and departure date.');

    calendarOptions().onChoose({
      arrival: '2027-07-01',
      departure: '2027-07-08'
    });
    await flush();
    expect(departure.value).toBe('2027-07-08');
    expect(status()).toBe('Pitches free: 1');
    expect(detail()).toContain('84');

    choose('departure', '2027-07-09');
    expect(calendar.setDates).toHaveBeenLastCalledWith({
      arrival: '2027-07-01',
      departure: '2027-07-09'
    });
  });

  it('asks for the calendar again after a booking', async () => {
    view = mount();
    await flush();
    markers()[0].click();
    toggle().click();
    view.refresh();
    expect(calendar.destroy).toHaveBeenCalledTimes(1);
    expect(mountCalendar).toHaveBeenCalledTimes(2);
  });

  it('keeps the filters and the calendar for a map that replaces it', async () => {
    view = mount();
    await flush();
    filterOn('Comfort');
    markers()[0].click();
    toggle().click();
    view.destroy();

    view = mount();
    await flush();
    expect(shown()).toHaveLength(2);
    expect(find<HTMLDetailsElement>('.bu-map-filters').open).toBe(true);
    expect(mountCalendar).toHaveBeenCalledTimes(2);
  });

  it('has no filters when there is one type or the backend sends none', async () => {
    view = mount();
    await flush();
    view.destroy();
    loadMap.mockResolvedValue({
      ...map,
      accommodations: [
        { object_code: 'H-a', name: 'Comfort', properties: [power] }
      ]
    });
    view = mount();
    await flush();
    expect(find('.bu-map-filters')).toBeNull();
    view.destroy();
    loadMap.mockResolvedValue(map);
    view = mount();
    await flush();
    expect(find('.bu-map-filters')).toBeNull();
    expect(shown()).toHaveLength(2);
  });
});
