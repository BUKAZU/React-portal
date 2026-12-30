/**
 * Where the code of the 3D map comes from. It carries a whole 3D engine, so it
 * is only fetched for a map that has a model, and each build fetches it its own
 * way: the npm package as a chunk, the website bundle as a script next to it.
 */
type Map3dModule = typeof import('../components/MapPage/map3d');
export type Map3dLoader = () => Promise<Pick<Map3dModule, 'mountMap3d'>>;

let loader: Map3dLoader | null = null;

export function registerMap3d(next: Map3dLoader | null): void {
  loader = next;
}

/** Rejects when this build has no 3D map or its code does not load. */
export async function loadMap3d(): ReturnType<Map3dLoader> {
  if (!loader) throw new Error('No 3D map in this build');
  return loader();
}

export const MAP3D_SCRIPT = 'bukazu-map3d.js';

/**
 * Loads `bukazu-map3d.js` from the folder the website bundle came from. A plain
 * script and no module, because that needs no CORS headers from the host.
 *
 * @param bundle the script tag of the website bundle; null when it is unknown,
 *   such as for a bundle that was pasted into the page as a module.
 */
export function map3dScriptLoader(
  bundle: HTMLScriptElement | null,
  version: string
): Map3dLoader | null {
  if (!bundle?.src) return null;
  const url = new URL(MAP3D_SCRIPT, bundle.src);
  // The file name is fixed, so a cached copy of another release must not match.
  url.searchParams.set('v', version);
  const { nonce } = bundle;
  let loading: ReturnType<Map3dLoader> | null = null;

  return () => {
    loading ??= new Promise((resolve, reject) => {
      const fail = () => {
        // A later map may try again.
        loading = null;
        script.remove();
        reject(new Error(`${MAP3D_SCRIPT} did not load`));
      };
      const script = document.createElement('script');
      script.src = url.toString();
      if (nonce) script.nonce = nonce;
      script.addEventListener('error', fail);
      script.addEventListener('load', () => {
        if (window.BukazuMap3d) resolve(window.BukazuMap3d);
        else fail();
      });
      document.head.append(script);
    });
    return loading;
  };
}
