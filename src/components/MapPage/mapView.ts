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
import { el } from '../../_lib/dom';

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
  container.replaceChildren(
    form,
    status,
    el('div', { class: 'bu-map-scroll' }, canvas),
    detail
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
      detail.replaceChildren(title, el('span', {}, t(text)));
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

  function paint(): void {
    map!.spots.forEach((spot) => {
      const marker = markers.get(spot.id)!;
      marker.dataset.state = state(spot);
      marker.setAttribute('aria-label', label(spot));
      marker.setAttribute('title', label(spot));
      marker.setAttribute('aria-pressed', String(selected === spot));
    });
    showDetail();
  }

  function draw(): void {
    canvas.replaceChildren(
      el('img', { src: map!.image_url, alt: map!.name }),
      ...map!.spots.map((spot) => {
        const marker = el('button', { type: 'button', class: 'bu-map-spot' });
        marker.style.left = `${spot.x}%`;
        marker.style.top = `${spot.y}%`;
        marker.addEventListener('click', () => {
          selected = spot;
          paint();
        });
        markers.set(spot.id, marker);
        return marker;
      })
    );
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
      say(t('map_choose_dates'));
      return;
    }
    say(t('loading'));
    try {
      const spots = await fetchMapAvailability(config, map.location_id, chosen);
      if (mine !== run || destroyed) return;
      availability = new Map(spots.map((spot) => [spot.id, spot]));
      const free = map.spots.filter((spot) => state(spot) === 'free').length;
      say(free ? t('map_free_count', { count: free }) : t('map_none_free'));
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
      draw();
      void check();
    } catch (error) {
      if (destroyed) return;
      mapFailed = true;
      fail(error);
    }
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
    refresh,
    destroy() {
      destroyed = true;
      choices.set(container, {
        site,
        choice: {
          arrival: arrival.value,
          departure: departure.value,
          persons: persons.value,
          spotId: selected?.id ?? chosenSpot
        }
      });
      container.replaceChildren();
    }
  };
}
