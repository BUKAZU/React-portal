/**
 * The campground map in 3D: the model of the site, with the markers of the flat
 * map standing on it. Loaded on demand, see `_lib/map3d_loader.ts`.
 *
 * The model is a GLB file. A node with `extras.plan` says which rectangle of its
 * ground the flat map image covers, which places the markers. These nodes are
 * optional:
 *   pitch    one per pitch, with children `ground` (coloured by its state) and
 *            `booked` (what stands there, only shown while the pitch is taken)
 *   (any)    with `extras.label`: a place with a name, such as the playground
 */
import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type MeshStandardMaterial,
  type Object3D
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { MapSpot } from '../../_lib/camping_map';
import { el } from '../../_lib/dom';

export type PitchState = 'unknown' | 'free' | 'booked';

export interface Map3dOptions {
  modelUrl: string;
  spots: MapSpot[];
  /**
   * The marker of each pitch, by its id. They are moved into the 3D map. A
   * pitch whose marker is hidden cannot be picked and has no colour of its own.
   */
  markers: Map<string, HTMLElement>;
  onPick: (spot: MapSpot) => void;
  /** The browser took the 3D map away, for instance when memory runs out. */
  onLost: () => void;
  /** The visitor takes hold of the map, or lets go of it. */
  onActive: (active: boolean) => void;
}

export interface Map3dView {
  show: (
    state: (spot: MapSpot) => PitchState,
    selected: MapSpot | null
  ) => void;
  /** Closer by for a factor below 1, further away above it. */
  zoom: (factor: number) => void;
  destroy: () => void;
}

/** The rectangle on the ground of the model that the flat map image covers. */
interface Plan {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

interface Pitch {
  spot: MapSpot;
  marker: HTMLElement;
  /** Where the marker points at. */
  position: Vector3;
  /** Null when the model has nothing at this position. */
  model: PitchModel | null;
}

interface PitchModel {
  box: Box3;
  ground: Mesh<Mesh['geometry'], MeshLambertMaterial>;
  color: Color;
  booked: Object3D | undefined;
}

const BOOKED = new Color('#8d968f');
const PICKED = new Color('#ffc93c');
/** From above and in front, a little from the left. */
const VIEW = new Vector3(-0.16, 0.95, 0.75).normalize();
/** A press that moves further than this many pixels is no click. */
const CLICK_SLACK = 6;
const MARKER = { min: 14, max: 28 };

/** GLTFLoader makes names unique by numbering them: pitch, pitch_1, pitch_2. */
const named = (node: Object3D, name: string) =>
  node.name === name || node.name.startsWith(`${name}_`);

function isPlan(value: unknown): value is Plan {
  if (typeof value !== 'object' || value === null) return false;
  const { x0, x1, z0, z1 } = value as Partial<Plan>;
  return [x0, x1, z0, z1].every(Number.isFinite) && x0! < x1! && z0! < z1!;
}

/** Cheaper to draw than what the file asks for, which matters on phones. */
function plainMaterial(source: MeshStandardMaterial): MeshLambertMaterial {
  return new MeshLambertMaterial({
    color: source.color,
    map: source.map,
    vertexColors: source.vertexColors,
    transparent: source.transparent,
    opacity: source.opacity,
    side: source.side,
    flatShading: true
  });
}

async function loadModel(url: string): Promise<Object3D> {
  const [response] = await Promise.all([fetch(url), MeshoptDecoder.ready]);
  if (!response.ok) throw new Error(`3D map model failed (${response.status})`);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.parseAsync(await response.arrayBuffer(), '')).scene;
}

function disposeModel(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const material = node.material as Material & MeshLambertMaterial;
    material.map?.dispose();
    material.dispose();
  });
}

/** Rejects when the model does not load or the browser cannot draw it. */
export async function mountMap3d(
  container: HTMLElement,
  { modelUrl, spots, markers, onPick, onLost, onActive }: Map3dOptions
): Promise<Map3dView> {
  const root = await loadModel(modelUrl);
  let plan: Plan | undefined;
  const pitchNodes: Object3D[] = [];
  const labelNodes: Object3D[] = [];
  root.traverse((node) => {
    if (isPlan(node.userData.plan)) plan = node.userData.plan;
    if (named(node, 'pitch')) pitchNodes.push(node);
    if (typeof node.userData.label === 'string') labelNodes.push(node);
    if (node instanceof Mesh) {
      const source = node.material as MeshStandardMaterial;
      node.material = plainMaterial(source);
      source.dispose();
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  if (!plan) {
    disposeModel(root);
    throw new Error('3D map model has no plan');
  }
  const { x0, x1, z0, z1 } = plan;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true });
  } catch (error) {
    disposeModel(root);
    throw error;
  }

  const middle = new Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
  /** Everything below is relative to this, as a model has no fixed unit. */
  const radius = Math.hypot(x1 - x0, z1 - z0) / 2;

  const scene = new Scene();
  scene.add(root);
  root.updateMatrixWorld(true);

  const sun = new DirectionalLight(0xfff1d0, 3.3);
  sun.position
    .copy(middle)
    .add(new Vector3(-0.74, 1.26, 0.74).multiplyScalar(radius));
  sun.target.position.copy(middle);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = radius * 0.001;
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    near: radius * 0.1,
    far: radius * 4
  });
  scene.add(new HemisphereLight(0xe4f4ff, 0x9aa66a, 1.6), sun, sun.target);
  renderer.shadowMap.enabled = true;
  // The sun stands still: only a pitch that is taken or freed moves a shadow.
  renderer.shadowMap.autoUpdate = false;

  const canvas = renderer.domElement;
  canvas.className = 'bu-map-3d-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const labels = labelNodes.map((node) => ({
    element: el(
      'span',
      { class: 'bu-map-label' },
      node.userData.label as string
    ),
    position: node.getWorldPosition(new Vector3())
  }));
  const stage = el(
    'div',
    { class: 'bu-map-3d' },
    canvas,
    ...labels.map(({ element }) => element),
    ...markers.values()
  );
  container.replaceChildren(stage);

  const pitches = placePitches();
  const camera = new PerspectiveCamera(32, 1, radius * 0.02, radius * 20);
  const controls = new OrbitControls(camera, stage);
  controls.enableDamping = false;
  controls.maxPolarAngle = 1.25;
  controls.minDistance = radius * 0.1;
  controls.maxDistance = radius * 10;
  controls.target.copy(middle);

  let width = 0;
  let height = 0;
  let frame = 0;
  /** The visitor moved the map, so a resize keeps the view as it is. */
  let moved = false;
  let hovered: Pitch | null = null;
  let picked: MapSpot | null = null;
  let stateOf: (spot: MapSpot) => PitchState = () => 'unknown';
  let press: { x: number; y: number; target: EventTarget | null } | null = null;

  /** Every pitch of the app, with the pitch of the model that is closest by. */
  function placePitches(): Pitch[] {
    const left = new Set(pitchNodes);
    const position = new Vector3();
    const placed = spots.map((spot): Pitch => {
      const x = x0 + ((x1 - x0) * spot.x) / 100;
      const z = z0 + ((z1 - z0) * spot.y) / 100;
      const [closest] = [...left]
        .map((node) => {
          node.getWorldPosition(position);
          return { node, distance: Math.hypot(position.x - x, position.z - z) };
        })
        .filter(({ distance }) => distance < radius * 0.04)
        .sort((a, b) => a.distance - b.distance);
      if (closest) left.delete(closest.node);
      const model = closest ? pitchModel(closest.node) : null;
      const marker = markers.get(spot.id)!;
      const top = new Vector3(x, radius * 0.03, z);
      if (model) model.box.getCenter(top).setY(radius * 0.03);
      return { spot, marker, position: top, model };
    });
    // A pitch that is not offered here should not look like one that is.
    left.forEach((node) => {
      node.visible = false;
    });
    return placed;
  }

  function pitchModel(node: Object3D): PitchModel | null {
    const ground = node.children.find((child) => named(child, 'ground'));
    if (!(ground instanceof Mesh)) return null;
    const box = new Box3().setFromObject(ground);
    // As high as a tent, so that pressing one that stands there works as well.
    box.max.y += radius * 0.025;
    return {
      box,
      ground,
      color: ground.material.color.clone(),
      booked: node.children.find((child) => named(child, 'booked'))
    };
  }

  function draw(): void {
    frame = 0;
    if (!width) return;
    renderer.render(scene, camera);
    const perUnit = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    /** Puts an element at a place in the model; null behind the camera. */
    const place = (element: HTMLElement, position: Vector3, layer: number) => {
      const distance = camera.position.distanceTo(position);
      const point = position.clone().project(camera);
      const x = ((point.x + 1) / 2) * width;
      const y = ((1 - point.y) / 2) * height;
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.zIndex = String(
        layer + Math.round(1000 * (1 - distance / camera.far))
      );
      // Behind the camera everything is mirrored back into view.
      const visible = point.z <= 1;
      element.style.visibility = visible ? '' : 'hidden';
      return visible ? { x, y, scale: perUnit / distance } : null;
    };

    // Pitches stay on top of names, as those cannot be pressed.
    const taken: { x: number; y: number }[] = [];
    pitches.forEach(({ spot, marker, position }) => {
      const at = place(marker, position, 1000);
      if (!at || marker.hidden) return;
      taken.push(at);
      const size = Math.max(MARKER.min, at.scale * radius * 0.034);
      const pixels = spot === picked ? MARKER.max : Math.min(MARKER.max, size);
      marker.style.setProperty('--bu-map-marker', `${pixels}px`);
    });

    // A name that pitches or a name closer by would cover waits for more room.
    const shown: { x: number; y: number; w: number; h: number }[] = [];
    labels
      .map(({ element, position }) => ({
        element,
        at: place(element, position, 0)
      }))
      .sort((a, b) => (b.at?.scale ?? 0) - (a.at?.scale ?? 0))
      .forEach(({ element, at: center }) => {
        if (!center) return;
        const { x, y } = center;
        const w = element.offsetWidth;
        const h = element.offsetHeight;
        const under = taken.filter(
          (at) => Math.abs(at.x - x) < w / 2 && Math.abs(at.y - y) < h
        );
        const covered = shown.some(
          (other) =>
            Math.abs(other.x - x) < (other.w + w) / 2 &&
            Math.abs(other.y - y) < (other.h + h) / 2
        );
        if (covered || under.length > 1) element.style.visibility = 'hidden';
        else shown.push({ x, y, w, h });
      });
  }

  function requestDraw(): void {
    frame ||= requestAnimationFrame(draw);
  }

  function colour(): void {
    pitches.forEach((pitch) => {
      if (!pitch.model) return;
      const { ground, color } = pitch.model;
      ground.material.color.copy(color);
      if (pitch.marker.hidden) {
        ground.material.color.lerp(BOOKED, 0.85);
      } else if (pitch.spot === picked || pitch === hovered) {
        ground.material.color.copy(PICKED);
      } else if (stateOf(pitch.spot) === 'booked') {
        ground.material.color.lerp(BOOKED, 0.7);
      }
    });
    requestDraw();
  }

  /** As close by as shows the whole plan, with some room around it. */
  function fit(): void {
    const corners = [
      new Vector3(x0, 0, z0),
      new Vector3(x1, 0, z0),
      new Vector3(x0, 0, z1),
      new Vector3(x1, 0, z1)
    ];
    const target = middle.clone();
    let distance = radius;
    let fits = false;
    while (!fits && distance < radius * 9) {
      distance *= 1.03;
      camera.position.copy(target).addScaledVector(VIEW, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const seen = corners.map((corner) => corner.clone().project(camera));
      const tops = seen.map(({ y }) => y);
      // What is closer by looks larger, so the middle of the site is not the
      // middle of the picture.
      const off = (Math.max(...tops) + Math.min(...tops)) / 2;
      target.z -= off * distance * Math.tan((camera.fov * Math.PI) / 360);
      fits =
        Math.abs(off) < 0.05 &&
        seen.every(({ x, y }) => Math.abs(x) < 0.96 && Math.abs(y) < 0.9);
    }
    controls.target.copy(target);
    controls.maxDistance = distance * 1.3;
    controls.update();
  }

  function resize(): void {
    const box = stage.getBoundingClientRect();
    // Hidden while the booking form is open.
    if (!box.width || !box.height) return;
    if (box.width === width && box.height === height) return;
    ({ width, height } = box);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (!moved) fit();
    requestDraw();
  }

  const raycaster = new Raycaster();

  function pitchAt(event: PointerEvent): Pitch | null {
    const box = stage.getBoundingClientRect();
    raycaster.setFromCamera(
      new Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        1 - ((event.clientY - box.top) / box.height) * 2
      ),
      camera
    );
    const point = new Vector3();
    let found: Pitch | null = null;
    let closest = Infinity;
    pitches.forEach((pitch) => {
      if (!pitch.model || pitch.marker.hidden) return;
      if (!raycaster.ray.intersectBox(pitch.model.box, point)) return;
      const distance = point.distanceTo(camera.position);
      if (distance >= closest) return;
      closest = distance;
      found = pitch;
    });
    return found;
  }

  /**
   * Until the visitor takes hold of the map, the wheel and a swipe scroll the
   * page as they do everywhere else.
   */
  function activate(active: boolean): void {
    controls.enabled = active;
    stage.style.touchAction = active ? 'none' : 'pan-y';
    onActive(active);
  }

  function pointerDown(event: PointerEvent): void {
    press = { x: event.clientX, y: event.clientY, target: event.target };
    // A mouse does not scroll by dragging, so it can take hold at once.
    if (event.pointerType === 'mouse' && !controls.enabled) activate(true);
  }

  function pointerUp(event: PointerEvent): void {
    const from = press;
    press = null;
    if (!from) return;
    const distance = Math.hypot(event.clientX - from.x, event.clientY - from.y);
    if (distance > CLICK_SLACK) return;
    if (!controls.enabled) activate(true);
    // The controls capture the pointer, so a marker gets no click of its own.
    const pitch =
      pitches.find(({ marker }) => marker.contains(from.target as Node)) ??
      pitchAt(event);
    if (pitch) onPick(pitch.spot);
  }

  function pointerMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || event.buttons) return;
    const next = pitchAt(event);
    if (next === hovered) return;
    hovered = next;
    stage.style.cursor = next ? 'pointer' : '';
    colour();
  }

  function pointerCancel(): void {
    press = null;
  }

  function pressOutside(event: Event): void {
    if (!controls.enabled || stage.contains(event.target as Node)) return;
    activate(false);
  }

  /** Someone who tabs through the pitches has to see where they are. */
  function reveal(event: FocusEvent): void {
    const pitch = pitches.find(({ marker }) => marker === event.target);
    if (!pitch || press) return;
    const point = pitch.position.clone().project(camera);
    if (Math.abs(point.x) < 1 && Math.abs(point.y) < 1) return;
    const step = pitch.position.clone().sub(controls.target).setY(0);
    controls.target.add(step);
    camera.position.add(step);
    controls.update();
  }

  /** Keeps the site in view, however far the visitor drags it. */
  function changed(): void {
    const { target } = controls;
    const x = Math.min(x1, Math.max(x0, target.x));
    const z = Math.min(z1, Math.max(z0, target.z));
    camera.position.add(new Vector3(x - target.x, -target.y, z - target.z));
    target.set(x, 0, z);
    requestDraw();
  }

  function started(): void {
    moved = true;
  }

  function lost(event: Event): void {
    event.preventDefault();
    onLost();
  }

  // Before the controls see it, so that a mouse can take hold and drag at once.
  stage.addEventListener('pointerdown', pointerDown, { capture: true });
  stage.addEventListener('pointerup', pointerUp);
  stage.addEventListener('pointercancel', pointerCancel);
  stage.addEventListener('pointermove', pointerMove);
  stage.addEventListener('focusin', reveal);
  document.addEventListener('pointerdown', pressOutside);
  canvas.addEventListener('webglcontextlost', lost);
  controls.addEventListener('change', changed);
  controls.addEventListener('start', started);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  activate(false);
  resize();

  return {
    show(state, selected) {
      stateOf = state;
      picked = selected;
      pitches.forEach(({ spot, model }) => {
        if (model?.booked) model.booked.visible = state(spot) === 'booked';
      });
      renderer.shadowMap.needsUpdate = true;
      colour();
    },
    zoom(factor) {
      const { target, minDistance, maxDistance } = controls;
      const offset = camera.position.clone().sub(target);
      offset.setLength(
        Math.min(maxDistance, Math.max(minDistance, offset.length() * factor))
      );
      camera.position.copy(target).add(offset);
      moved = true;
      // Pressing the zoom button counted as letting go of the map.
      activate(true);
      controls.update();
      requestDraw();
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('pointerdown', pressOutside);
      canvas.removeEventListener('webglcontextlost', lost);
      controls.dispose();
      disposeModel(root);
      sun.shadow.dispose();
      renderer.dispose();
      markers.forEach((marker) => {
        marker.style.removeProperty('--bu-map-marker');
        marker.style.removeProperty('visibility');
        marker.style.removeProperty('z-index');
      });
      stage.remove();
    }
  };
}
