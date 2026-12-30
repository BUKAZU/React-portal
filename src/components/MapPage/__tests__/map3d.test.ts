import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Scene,
  Texture,
  type MeshLambertMaterial
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { MapSpot } from '../../../_lib/camping_map';
import { mountMap3d, type Map3dView, type PitchState } from '../map3d';

/** jsdom has no pointer events. */
class FakePointerEvent extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  constructor(type: string, init: PointerEventInit) {
    super(type, init);
    this.pointerId = init.pointerId!;
    this.pointerType = init.pointerType!;
  }
}

const mockRenderer = {
  render: jest.fn(),
  setSize: jest.fn(),
  setPixelRatio: jest.fn(),
  dispose: jest.fn()
};
const mockCreate = jest.fn();
// jsdom has no WebGL; everything else of three.js is real.
jest.mock('three', () => ({
  ...jest.requireActual('three'),
  WebGLRenderer: jest.fn(() => {
    mockCreate();
    return {
      ...mockRenderer,
      shadowMap: {},
      domElement: globalThis.document.createElement('canvas')
    };
  })
}));
jest.mock('three/addons/libs/meshopt_decoder.module.js', () => ({
  MeshoptDecoder: { ready: Promise.resolve() }
}));

const PLAN = { x0: -80, x1: 80, z0: -50, z1: 50 };
const GREEN = '#00ff00';

const mesh = (name: string, material = new MeshStandardMaterial()) => {
  const node = new Mesh(new BoxGeometry(8, 0.1, 8), material);
  node.name = name;
  return node;
};

function pitch(name: string, x: number, z: number): Group {
  const node = new Group();
  node.name = name;
  node.position.set(x, 0, z);
  node.add(
    mesh('ground', new MeshStandardMaterial({ color: GREEN })),
    mesh('booked')
  );
  return node;
}

function place(label: string, x: number, z: number): Object3D {
  const node = new Object3D();
  node.userData.label = label;
  node.position.set(x, 3, z);
  return node;
}

const spot = (id: string, x: number, y: number): MapSpot => ({
  id,
  object_code: 'H',
  instance_id: 1,
  x,
  y,
  name: `Pitch ${id}`,
  house_type: 'camping_place'
});
/** a and b stand on a pitch of the model, c where the model has none. */
let spots: MapSpot[];
let site: Object3D;
let resize: () => void;
let frame: FrameRequestCallback | null;
let size: { width: number; height: number };
let view: Map3dView | null;
let container: HTMLElement;
let markers: Map<string, HTMLElement>;
const onPick = jest.fn();
const onLost = jest.fn();
const onActive = jest.fn();
const disconnect = jest.fn();
const fetchModel = jest.fn();

const stage = () => container.querySelector<HTMLElement>('.bu-map-3d')!;
const ground = (index: number) =>
  site.children[index].children[0] as Mesh<BoxGeometry, MeshLambertMaterial>;
const color = (index: number) =>
  `#${ground(index).material.color.getHexString()}`;
const at = (element: HTMLElement) => ({
  x: Number.parseFloat(element.style.left),
  y: Number.parseFloat(element.style.top)
});
const label = (text: string) =>
  Array.from(container.querySelectorAll<HTMLElement>('.bu-map-label')).find(
    (element) => element.textContent === text
  )!;

function draw(): void {
  const next = frame;
  frame = null;
  next?.(0);
}

async function mount(): Promise<void> {
  view = await mountMap3d(container, {
    modelUrl: 'https://cdn.test/site.glb',
    spots,
    markers,
    onPick,
    onLost,
    onActive
  });
  draw();
}

function pointer(
  type: string,
  { x, y }: { x: number; y: number },
  init: PointerEventInit = {},
  target: Element = stage()
): void {
  target.dispatchEvent(
    new FakePointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'mouse',
      ...init
    })
  );
}

function press(
  point: { x: number; y: number },
  init: PointerEventInit = {},
  target?: Element
): void {
  pointer('pointerdown', point, init, target);
  pointer('pointerup', point, init, target);
}

function wheel(): boolean {
  const event = new WheelEvent('wheel', { deltaY: -100, cancelable: true });
  stage().dispatchEvent(event);
  draw();
  return event.defaultPrevented;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCreate.mockReset();
  spots = [spot('a', 50, 50), spot('b', 75, 50), spot('c', 10, 10)];
  size = { width: 800, height: 500 };
  frame = null;
  view = null;
  site = new Object3D();
  site.userData.plan = PLAN;
  site.add(
    pitch('pitch', 0, 0),
    pitch('pitch_1', 40, 0),
    // Not offered in the app.
    pitch('pitch_2', -40, 30),
    place('Playground', 0, -30)
  );
  jest
    .spyOn(GLTFLoader.prototype, 'parseAsync')
    .mockImplementation(async () => {
      const scene = new Scene();
      scene.add(site);
      return { scene } as never;
    });
  fetchModel.mockResolvedValue({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(0)
  });
  Object.assign(globalThis, {
    fetch: fetchModel,
    ResizeObserver: class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe = jest.fn();
      disconnect = disconnect;
    }
  });
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((next) => {
    frame = next;
    return 1;
  });
  jest
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(() => ({ left: 0, top: 0, ...size }) as DOMRect);
  jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(80);
  jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
  jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500);
  Object.assign(HTMLElement.prototype, {
    setPointerCapture: jest.fn(),
    releasePointerCapture: jest.fn()
  });
  container = document.body.appendChild(document.createElement('div'));
  markers = new Map(
    spots.map(({ id }) => [id, document.createElement('button')])
  );
});

afterEach(() => {
  view?.destroy();
  container.remove();
  jest.restoreAllMocks();
});

describe('mountMap3d', () => {
  it('puts the markers and names on the model', async () => {
    await mount();

    expect(fetchModel).toHaveBeenCalledWith('https://cdn.test/site.glb');
    expect(mockRenderer.render).toHaveBeenCalledTimes(1);
    const [a, b, c] = spots.map(({ id }) => at(markers.get(id)!));
    expect(b.x).toBeGreaterThan(a.x);
    expect(c.x).toBeLessThan(a.x);
    expect(c.y).toBeLessThan(a.y);
    [a, b, c].forEach(({ x, y }) => {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(800);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(500);
    });
    expect(label('Playground').style.visibility).toBe('');
  });

  it('hides a pitch of the model that is not in the app', async () => {
    await mount();
    expect(site.children.slice(0, 3).map(({ visible }) => visible)).toEqual([
      true,
      true,
      false
    ]);
  });

  it('draws the texture and colours of the model', async () => {
    const map = new Texture();
    const dispose = jest.spyOn(map, 'dispose');
    site.add(mesh('grass', new MeshStandardMaterial({ map })));
    await mount();
    const grass = site.children[4] as Mesh<BoxGeometry, MeshLambertMaterial>;
    expect(grass.material.map).toBe(map);
    expect(color(0)).toBe(GREEN);

    view!.destroy();
    expect(dispose).toHaveBeenCalled();
    view = null;
  });

  it('shows which pitches are taken and which one is picked', async () => {
    await mount();
    const states: Record<string, PitchState> = { a: 'free', b: 'booked' };
    view!.show(({ id }) => states[id] ?? 'unknown', spots[0]);
    draw();

    const picked = `#${new Color('#ffc93c').getHexString()}`;
    expect(color(0)).toBe(picked);
    expect([GREEN, picked]).not.toContain(color(1));
    const booked = [0, 1].map((n) => site.children[n].children[1].visible);
    expect(booked).toEqual([false, true]);
    expect(markers.get('a')!.style.getPropertyValue('--bu-map-marker')).toBe(
      '28px'
    );

    view!.show(() => 'free', null);
    expect(color(0)).toBe(GREEN);
    expect(color(1)).toBe(GREEN);
  });

  it('greys out a pitch with a hidden marker and does not pick it', async () => {
    await mount();
    const markerA = markers.get('a')!;
    markerA.hidden = true;
    view!.show(() => 'free', spots[0]);
    draw();
    expect(color(0)).not.toBe(GREEN);
    expect(color(0)).not.toBe(`#${new Color('#ffc93c').getHexString()}`);
    press(at(markerA));
    expect(onPick).not.toHaveBeenCalled();

    markerA.hidden = false;
    view!.show(() => 'free', null);
    expect(color(0)).toBe(GREEN);
  });

  it('picks the pitch or marker that is pressed', async () => {
    await mount();
    const markerA = markers.get('a')!;
    press(at(markerA));
    expect(onPick).toHaveBeenLastCalledWith(spots[0]);

    press({ x: 1, y: 1 }, {}, markers.get('c'));
    expect(onPick).toHaveBeenLastCalledWith(spots[2]);

    onPick.mockClear();
    // Beside the site, and the end of a drag.
    press({ x: 2, y: 2 });
    pointer('pointerdown', at(markerA));
    pointer('pointerup', { x: at(markerA).x + 40, y: at(markerA).y });
    // A press that began elsewhere or that the browser took over.
    pointer('pointerup', at(markerA));
    pointer('pointerdown', at(markerA));
    pointer('pointercancel', at(markerA));
    pointer('pointerup', at(markerA));
    expect(onPick).not.toHaveBeenCalled();
  });

  it.each(['a, b, c', 'c, b, a'])(
    'picks the pitch in front of the one behind it, listed as %s',
    async (order) => {
      // So tall that it stands in front of the other one.
      site.children[1].position.set(0, 0, 9);
      site.children[1].children[0].scale.set(1, 200, 1);
      const [a, b, c] = spots;
      Object.assign(b, { x: 50, y: 59 });
      spots = order === 'a, b, c' ? [a, b, c] : [c, b, a];
      await mount();
      press(at(markers.get('a')!));
      expect(onPick).toHaveBeenLastCalledWith(b);
    }
  );

  it('lights up the pitch under the mouse', async () => {
    await mount();
    const point = at(markers.get('a')!);
    pointer('pointermove', point);
    expect(stage().style.cursor).toBe('pointer');
    expect(color(0)).not.toBe(GREEN);
    pointer('pointermove', point);

    pointer('pointermove', { x: 2, y: 2 });
    expect(stage().style.cursor).toBe('');
    expect(color(0)).toBe(GREEN);

    pointer('pointermove', point, { buttons: 1 });
    pointer('pointermove', point, { pointerType: 'touch' });
    expect(color(0)).toBe(GREEN);
  });

  it('leaves the wheel to the page until the map is pressed', async () => {
    await mount();
    expect(onActive).toHaveBeenLastCalledWith(false);
    expect(stage().style.touchAction).toBe('pan-y');
    expect(wheel()).toBe(false);

    press({ x: 2, y: 2 });
    expect(onActive).toHaveBeenLastCalledWith(true);
    expect(stage().style.touchAction).toBe('none');
    const before = at(markers.get('b')!);
    expect(wheel()).toBe(true);
    expect(at(markers.get('b')!)).not.toEqual(before);

    pointer('pointerdown', { x: 2, y: 2 }, {}, document.body);
    pointer('pointerdown', { x: 2, y: 2 }, {}, document.body);
    expect(onActive).toHaveBeenLastCalledWith(false);
    expect(wheel()).toBe(false);
  });

  it('takes a tap, not a swipe, as taking hold on a phone', async () => {
    await mount();
    const touch = { pointerType: 'touch' };
    pointer('pointerdown', { x: 2, y: 200 }, touch);
    pointer('pointerup', { x: 2, y: 100 }, touch);
    expect(onActive).toHaveBeenLastCalledWith(false);

    press({ x: 2, y: 2 }, touch);
    expect(onActive).toHaveBeenLastCalledWith(true);
  });

  it('zooms with buttons, up to a limit', async () => {
    await mount();
    const width = () => at(markers.get('b')!).x - at(markers.get('a')!).x;
    const start = width();
    view!.zoom(0.5);
    draw();
    const closer = width();
    expect(closer).toBeGreaterThan(start * 1.5);
    expect(onActive).toHaveBeenLastCalledWith(true);
    view!.zoom(2);
    draw();
    expect(width()).toBeCloseTo(start, 0);
    view!.zoom(100);
    draw();
    expect(width()).toBeGreaterThan(start / 2);
  });

  it('hides what is behind the camera', async () => {
    site.add(place('Far', 0, 5000), place('Further', 0, 6000));
    await mount();
    expect(label('Far').style.visibility).toBe('hidden');

    view!.zoom(0.001);
    draw();
    // Only the pitch in the middle is still in front of it.
    expect(markers.get('a')!.style.visibility).toBe('');
  });

  it('hides a marker that ends up behind the camera', async () => {
    spots[2].y = 100;
    await mount();
    view!.zoom(0.001);
    draw();
    expect(markers.get('c')!.style.visibility).toBe('hidden');
  });

  it('leaves out names that would cover each other or the pitches', async () => {
    site.add(
      place('Next to it', 1, -30),
      place('On the pitches', 20, 5),
      place('Clear', -60, 45)
    );
    await mount();
    const hidden = (text: string) => label(text).style.visibility;
    expect([hidden('Playground'), hidden('Next to it')].sort()).toEqual([
      '',
      'hidden'
    ]);
    expect(hidden('Clear')).toBe('');
  });

  it('follows the size of its place on the page', async () => {
    await mount();
    const before = at(markers.get('b')!);
    resize();
    expect(frame).toBeNull();

    // Hidden behind the booking form.
    size = { width: 0, height: 0 };
    resize();
    expect(frame).toBeNull();

    size = { width: 400, height: 500 };
    resize();
    draw();
    expect(mockRenderer.setSize).toHaveBeenLastCalledWith(400, 500, false);
    expect(at(markers.get('b')!).x).toBeLessThan(before.x);

    // Once the visitor moved it, the view stays.
    view!.zoom(0.5);
    draw();
    size = { width: 800, height: 500 };
    resize();
    draw();
    expect(at(markers.get('b')!).x).toBeGreaterThan(before.x);
  });

  it('draws nothing while it has no size', async () => {
    size = { width: 0, height: 0 };
    await mount();
    view!.show(() => 'free', null);
    draw();
    expect(mockRenderer.render).not.toHaveBeenCalled();
  });

  it('shows a pitch that gets the focus out of view', async () => {
    await mount();
    const markerB = markers.get('b')!;
    markerB.focus();
    expect(frame).toBeNull();
    markerB.blur();

    view!.zoom(0.1);
    draw();
    expect(at(markerB).x).toBeGreaterThan(800);
    markerB.focus();
    draw();
    expect(at(markerB).x).toBeGreaterThan(0);
    expect(at(markerB).x).toBeLessThan(800);

    stage().tabIndex = 0;
    stage().focus();
    expect(frame).toBeNull();
  });

  it('turns when it is dragged', async () => {
    await mount();
    const before = at(markers.get('b')!);
    pointer('pointerdown', { x: 300, y: 300 });
    pointer('pointermove', { x: 200, y: 300 }, { buttons: 1 });
    pointer('pointerup', { x: 200, y: 300 });
    draw();
    expect(at(markers.get('b')!)).not.toEqual(before);
  });

  it('works with a model that has a plan only', async () => {
    const bare = new Group();
    bare.name = 'pitch';
    site.clear();
    site.add(bare);
    await mount();
    view!.show(() => 'booked', spots[0]);
    draw();
    press(at(markers.get('a')!));
    expect(onPick).not.toHaveBeenCalled();
    press({ x: 0, y: 0 }, {}, markers.get('a'));
    expect(onPick).toHaveBeenCalledWith(spots[0]);
  });

  it('shows a taken pitch without anything to put on it', async () => {
    site.children[0].children[1].removeFromParent();
    await mount();
    view!.show(() => 'booked', null);
    expect(color(0)).not.toBe(GREEN);
  });

  it('says so when the browser takes the drawing away', async () => {
    await mount();
    const event = new Event('webglcontextlost', { cancelable: true });
    container.querySelector('canvas')!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it('cleans up after itself', async () => {
    await mount();
    view!.destroy();
    view = null;
    expect(container.childNodes).toHaveLength(0);
    expect(mockRenderer.dispose).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
    const marker = markers.get('a')!;
    expect(marker.style.getPropertyValue('--bu-map-marker')).toBe('');
    expect(marker.style.zIndex).toBe('');
  });

  it('rejects a model that does not load', async () => {
    fetchModel.mockResolvedValue({ ok: false, status: 404 });
    await expect(mount()).rejects.toThrow('3D map model failed (404)');
  });

  it.each([
    undefined,
    null,
    'plan',
    { x0: 1 },
    { x0: 0, x1: 0, z0: 0, z1: 1 },
    { x0: 0, x1: 1, z0: 1, z1: 0 }
  ])('rejects a model with the plan %j', async (plan) => {
    site.userData.plan = plan;
    await expect(mount()).rejects.toThrow('3D map model has no plan');
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('rejects in a browser that cannot draw 3D', async () => {
    mockCreate.mockImplementation(() => {
      throw new Error('no WebGL');
    });
    await expect(mount()).rejects.toThrow('no WebGL');
    expect(container.childNodes).toHaveLength(0);
  });
});
