/** Framework-free campground map: pick dates, then a free pitch. */
import { formatNumber, t } from '../../intl';
import { addDays } from '../../_lib/article_times';
import type { ApiConfig } from '../../_lib/articles';
import {
  CampingMapError,
  fetchCampingMap,
  fetchMapAvailability,
  type CampingMap,
  type MapSpot,
  type MapStay,
  type SpotAvailability
} from '../../_lib/camping_map';
import { Parse_EN_US } from '../../_lib/date_helper';
import { el, setText } from '../../_lib/dom';
import { loadMap3d } from '../../_lib/map3d_loader';
import { reportError } from '../../_lib/sentry';
import type { Map3dView } from './map3d';
import {
  createMapFilters,
  fittingTypes,
  NO_FILTERS,
  type MapFilters
} from './mapFiltersView';
import { mountPitchCalendar, type PitchCalendar } from './pitchCalendarView';

/** The pitch and stay the guest wants to book. */
export interface PitchSelection extends Omit<MapStay, 'currency'> {
  objectCode: string;
  instanceId: number | null;
  name: string;
  houseType: string;
}

export interface MapViewOptions {
  config: ApiConfig;
  /** Any accommodation at the location whose map is shown. */
  objectCode: string;
  onBook: (selection: PitchSelection) => void;
}

/** What the visitor chose on the map. */
interface MapChoice {
  arrival: string;
  departure: string;
  persons: string;
  spotId: string | null;
  /** Went back from the 3D map to the flat one. */
  flat: boolean;
  filters: MapFilters;
  calendarOpen: boolean;
}

/** For a map that replaces one, such as for another language. */
const choices = new WeakMap<HTMLElement, { site: string; choice: MapChoice }>();

export interface MapView {
  /** Prices are quoted in this currency; undefined for the portal default. */
  setCurrency: (currency?: string) => void;
  /** Ask for the availability again, e.g. after a booking. */
  refresh: () => void;
  destroy: () => void;
}

/**
 * The map does not say how many persons a pitch holds, so this is high enough
 * for group accommodations; the booking form lowers it to what fits.
 */
const PERSONS = Array.from({ length: 30 }, (_, index) => index + 1);

export function mountMapView(
  container: HTMLElement,
  { config, objectCode, onBook }: MapViewOptions
): MapView {
  const site = JSON.stringify([config.apiUrl, config.portalCode, objectCode]);
  const kept = choices.get(container);
  const choice = kept?.site === site ? kept.choice : undefined;
  let map: CampingMap | null = null;
  let availability: Map<string, SpotAvailability> | null = null;
  let selected: MapSpot | null = null;
  let currency: string | undefined;
  let run = 0;
  /** The last availability request failed. */
  let failed = false;
  /** The map itself could not be shown. */
  let mapFailed = false;
  let destroyed = false;
  const markers = new Map<string, HTMLButtonElement>();
  let view3d: Map3dView | null = null;
  let flat = choice?.flat ?? false;
  let loading3d = false;
  let filters = choice?.filters ?? NO_FILTERS;
  let calendarOpen = choice?.calendarOpen ?? false;
  let calendar: { objectCode: string; view: PitchCalendar } | null = null;

  const today = addDays(new Date(), 0);
  const arrival = el('input', { type: 'date', name: 'arrival', min: today });
  const departure = el('input', {
    type: 'date',
    name: 'departure',
    min: addDays(new Date(), 1)
  });
  const persons = el('select', { name: 'persons' });
  persons.append(
    ...PERSONS.map((value) =>
      el('option', { value: String(value) }, String(value))
    )
  );
  persons.value = choice?.persons ?? '2';
  arrival.value = choice?.arrival ?? '';
  departure.value = choice?.departure ?? '';
  if (arrival.value) departure.min = addDays(Parse_EN_US(arrival.value), 1);
  const chosenSpot = choice?.spotId ?? null;

  const field = (label: string, control: HTMLElement) =>
    el('label', { class: 'bu-map-field' }, el('span', {}, label), control);
  const form = el(
    'form',
    { class: 'bu-map-form' },
    field(t('camping_place.arrival_date'), arrival),
    field(t('camping_place.departure_date'), departure),
    field(t('persons_label'), persons)
  );
  const status = el('p', { class: 'bu-map-status', role: 'status' });
  const detail = el('div', { class: 'bu-map-detail', 'aria-live': 'polite' });
  const canvas = el('div', { class: 'bu-map-canvas' });
  const button = (text: string, onClick: () => void) => {
    const node = el('button', { type: 'button', class: 'bu-map-tool' }, text);
    node.addEventListener('click', onClick);
    return node;
  };
  const zoomButton = (sign: string, text: string, factor: number) => {
    const node = button(sign, () => view3d?.zoom(factor));
    node.setAttribute('aria-label', t(text));
    node.setAttribute('title', t(text));
    return node;
  };
  const zoomIn = zoomButton('+', 'map_zoom_in', 1 / 1.4);
  const zoomOut = zoomButton('−', 'map_zoom_out', 1.4);
  const toggle = button('', () => {
    // Not disabled meanwhile, as that would take the focus away.
    if (loading3d) return;
    flat = !flat;
    if (flat) drawFlat();
    else void draw3d();
  });
  const hint = el('span', { class: 'bu-map-hint' }, t('map_3d_hint'));
  /** Only there for a site with a 3D model, once that can be shown. */
  const tools = el(
    'div',
    { class: 'bu-map-tools' },
    zoomIn,
    zoomOut,
    toggle,
    hint
  );
  tools.hidden = true;
  const filterHost = el('div', { style: 'display: contents' });
  const calendarToggle = button('', () => {
    calendarOpen = !calendarOpen;
    showCalendar();
  });
  const calendarNote = el('p', { class: 'bu-map-note' });
  const calendarHost = el('div', { class: 'bu-map-months' });
  /** Only there while a pitch is picked. */
  const calendarBox = el(
    'div',
    { class: 'bu-map-calendar' },
    calendarToggle,
    calendarNote,
    calendarHost
  );
  calendarBox.hidden = true;
  container.replaceChildren(
    form,
    filterHost,
    status,
    el('div', { class: 'bu-map-scroll' }, canvas),
    tools,
    detail,
    calendarBox
  );

  /**
   * The chosen stay, or null while the dates are not a stay. Browsers fire
   * change for every typed segment, so half-typed dates such as the year 0002
   * or a departure before the arrival pass through here.
   */
  function stay(): MapStay | null {
    if (!arrival.value || !departure.value) return null;
    if (arrival.value < today || departure.value <= arrival.value) return null;
    return {
      arrival: arrival.value,
      departure: departure.value,
      persons: Number(persons.value),
      currency
    };
  }

  function state(spot: MapSpot): 'unknown' | 'free' | 'booked' {
    if (!availability) return 'unknown';
    return availability.get(spot.id)?.available ? 'free' : 'booked';
  }

  /** The pitches that fit the filters. */
  function shownSpots(): MapSpot[] {
    const { spots, accommodations } = map!;
    if (!accommodations) return spots;
    const types = fittingTypes(accommodations, filters);
    return spots.filter((spot) => types.has(spot.object_code));
  }

  function label(spot: MapSpot): string {
    const kind = state(spot);
    if (kind === 'unknown') return spot.name;
    return `${spot.name}: ${t(kind === 'free' ? 'map_free' : 'map_booked')}`;
  }

  function showDetail(): void {
    if (!selected) {
      detail.replaceChildren();
      return;
    }
    const spot = selected;
    const chosen = stay();
    const entry = availability?.get(spot.id);
    const title = el('strong', {}, spot.name);
    if (!chosen || !entry?.price) {
      let text = 'map_not_available_for_dates';
      if (!chosen) text = 'map_choose_dates';
      else if (!availability)
        text = failed ? 'something_went_wrong_please_try_again' : 'loading';
      const others = siblings(spot).filter((other) => state(other) === 'free');
      detail.replaceChildren(
        title,
        el('span', {}, t(text)),
        others.length
          ? el('span', {}, t('map_others_free', { count: others.length }))
          : ''
      );
      return;
    }
    const book = el(
      'button',
      { type: 'button', class: 'bu-map-book' },
      t('book')
    );
    book.addEventListener('click', () =>
      onBook({
        objectCode: spot.object_code,
        instanceId: spot.instance_id,
        name: spot.name,
        houseType: spot.house_type,
        arrival: chosen.arrival,
        departure: chosen.departure,
        persons: chosen.persons
      })
    );
    detail.replaceChildren(
      title,
      el(
        'span',
        { class: 'bu-map-price' },
        formatNumber(entry.price.total_price, {
          style: 'currency',
          currency: entry.price.currency
        })
      ),
      book
    );
  }

  /** Other pitches of the same accommodation, which the calendar shares. */
  const siblings = (spot: MapSpot) =>
    map!.spots.filter(
      (other) => other !== spot && other.object_code === spot.object_code
    );

  function closeCalendar(): void {
    calendar?.view.destroy();
    calendar = null;
  }

  function showCalendar(): void {
    calendarBox.hidden = !selected;
    calendarToggle.textContent = t(
      calendarOpen ? 'map_hide_calendar' : 'map_show_calendar'
    );
    calendarToggle.setAttribute('aria-expanded', String(calendarOpen));
    calendarNote.hidden = !calendarOpen;
    if (!selected || !calendarOpen) {
      closeCalendar();
      return;
    }
    const { object_code: code, name } = selected;
    setText(
      calendarNote,
      siblings(selected).length ? t('map_calendar_shared', { pitch: name }) : ''
    );
    const dates = { arrival: arrival.value, departure: departure.value };
    if (calendar?.objectCode === code) {
      calendar.view.setDates(dates);
      return;
    }
    closeCalendar();
    calendar = {
      objectCode: code,
      view: mountPitchCalendar(calendarHost, {
        config,
        objectCode: code,
        dates,
        onChoose: (chosen) => {
          arrival.value = chosen.arrival;
          departure.min = addDays(Parse_EN_US(chosen.arrival), 1);
          departure.value = chosen.departure;
          void check();
        }
      })
    };
  }

  function filter(next: MapFilters): void {
    filters = next;
    if (selected && !shownSpots().includes(selected)) selected = null;
    paint();
    if (availability) sayFree();
    else if (!stay()) sayChoose();
  }

  function sayChoose(): void {
    say(t(shownSpots().length ? 'map_choose_dates' : 'map_no_match'));
  }

  function sayFree(): void {
    const isFree = (spot: MapSpot) => state(spot) === 'free';
    const shown = shownSpots();
    const free = shown.filter(isFree).length;
    if (free) say(t('map_free_count', { count: free }));
    else if (!shown.length) say(t('map_no_match'));
    else if (map!.spots.some(isFree)) say(t('map_none_free_filtered'));
    else say(t('map_none_free'));
  }

  function paint(): void {
    const shown = new Set(shownSpots());
    map!.spots.forEach((spot) => {
      const marker = markers.get(spot.id)!;
      marker.hidden = !shown.has(spot);
      marker.dataset.state = state(spot);
      marker.setAttribute('aria-label', label(spot));
      marker.setAttribute('title', label(spot));
      marker.setAttribute('aria-pressed', String(selected === spot));
    });
    view3d?.show(state, selected);
    showDetail();
    showCalendar();
  }

  function pick(spot: MapSpot): void {
    selected = spot;
    paint();
  }

  function draw(): void {
    map!.spots.forEach((spot) => {
      const marker = el('button', { type: 'button', class: 'bu-map-spot' });
      marker.addEventListener('click', () => pick(spot));
      markers.set(spot.id, marker);
    });
    drawFlat();
  }

  function drawFlat(): void {
    view3d?.destroy();
    view3d = null;
    canvas.classList.remove('bu-map-canvas-3d');
    canvas.replaceChildren(
      el('img', { src: map!.image_url, alt: map!.name }),
      ...map!.spots.map((spot) => {
        const marker = markers.get(spot.id)!;
        marker.style.left = `${spot.x}%`;
        marker.style.top = `${spot.y}%`;
        return marker;
      })
    );
    syncTools();
  }

  function syncTools(): void {
    [zoomIn, zoomOut, hint].forEach((node) => {
      node.hidden = !view3d;
    });
    toggle.textContent = t(view3d ? 'map_show_flat' : 'map_show_3d');
  }

  /**
   * The flat map stays until the 3D one can replace it, and for good when that
   * does not work: guests can book from either.
   */
  async function draw3d(): Promise<void> {
    const { model_url: modelUrl, spots } = map!;
    if (!modelUrl) return;
    loading3d = true;
    try {
      const { mountMap3d } = await loadMap3d();
      if (destroyed) return;
      const host = el('div', {});
      const mounted = await mountMap3d(host, {
        modelUrl,
        spots,
        markers,
        onPick: pick,
        onLost: giveUp3d,
        onActive: (active) => {
          hint.style.visibility = active ? 'hidden' : '';
        }
      });
      if (destroyed) {
        mounted.destroy();
        return;
      }
      view3d = mounted;
      canvas.classList.add('bu-map-canvas-3d');
      canvas.replaceChildren(host);
      tools.hidden = false;
      syncTools();
      paint();
    } catch (error) {
      if (destroyed) return;
      reportError(error as Error);
      giveUp3d();
    } finally {
      loading3d = false;
    }
  }

  function giveUp3d(): void {
    drawFlat();
    paint();
    tools.hidden = true;
  }

  function fail(error: unknown): void {
    status.className = 'bu-map-status bukazu-error-message';
    status.textContent = t(
      error instanceof CampingMapError && error.status === 404
        ? 'map_not_found'
        : 'something_went_wrong_please_try_again'
    );
  }

  function say(message: string): void {
    status.className = 'bu-map-status';
    status.textContent = message;
  }

  async function check(): Promise<void> {
    const mine = ++run;
    const chosen = stay();
    availability = null;
    failed = false;
    if (!map) return;
    paint();
    if (!chosen) {
      sayChoose();
      return;
    }
    say(t('loading'));
    try {
      const spots = await fetchMapAvailability(config, map.location_id, chosen);
      if (mine !== run || destroyed) return;
      availability = new Map(spots.map((spot) => [spot.id, spot]));
      sayFree();
      paint();
    } catch (error) {
      if (mine !== run || destroyed) return;
      failed = true;
      fail(error);
      paint();
    }
  }

  async function load(): Promise<void> {
    mapFailed = false;
    say(t('loading'));
    try {
      const loaded = await fetchCampingMap(config, objectCode);
      if (destroyed) return;
      map = loaded;
      selected = map.spots.find((spot) => spot.id === chosenSpot) ?? null;
      showFilters(map);
      draw();
      if (flat) {
        tools.hidden = !map.model_url;
      } else {
        void draw3d();
      }
      void check();
    } catch (error) {
      if (destroyed) return;
      mapFailed = true;
      fail(error);
    }
  }

  function showFilters({ accommodations }: CampingMap): void {
    const node =
      accommodations && createMapFilters(accommodations, filters, filter);
    filterHost.replaceChildren(...(node ? [node] : []));
  }

  /** Asks for the availability, or for the map when that failed to load. */
  function refresh(): void {
    if (mapFailed) void load();
    else void check();
  }

  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('change', (event) => {
    // Only a whole new arrival moves the departure: clearing the departure
    // while it is edited itself would lose what the guest is typing.
    if (event.target === arrival && arrival.value >= today) {
      const first = addDays(Parse_EN_US(arrival.value), 1);
      departure.min = first;
      if (departure.value < first) departure.value = '';
    }
    // Always, so that the price of the previous stay never stays bookable.
    refresh();
  });

  void load();

  return {
    setCurrency(next) {
      if (next === currency) return;
      currency = next;
      refresh();
    },
    refresh() {
      // The calendar may have changed as well.
      closeCalendar();
      refresh();
    },
    destroy() {
      destroyed = true;
      closeCalendar();
      view3d?.destroy();
      choices.set(container, {
        site,
        choice: {
          arrival: arrival.value,
          departure: departure.value,
          persons: persons.value,
          spotId: selected?.id ?? chosenSpot,
          flat,
          filters,
          calendarOpen
        }
      });
      container.replaceChildren();
    }
  };
}
