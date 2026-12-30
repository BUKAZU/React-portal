import { loadMap3d, map3dScriptLoader, registerMap3d } from '../map3d_loader';

const module = { mountMap3d: jest.fn() };

function bundle(src: string, nonce?: string): HTMLScriptElement {
  const script = document.createElement('script');
  script.src = src;
  if (nonce) script.nonce = nonce;
  return script;
}

const added = () => Array.from(document.head.querySelectorAll('script'));

afterEach(() => {
  registerMap3d(null);
  document.head.replaceChildren();
  delete window.BukazuMap3d;
});

describe('loadMap3d', () => {
  it('loads the code the build registered', async () => {
    registerMap3d(() => Promise.resolve(module));
    await expect(loadMap3d()).resolves.toBe(module);
  });

  it('rejects in a build without the 3D map', async () => {
    await expect(loadMap3d()).rejects.toThrow('No 3D map in this build');
  });
});

describe('map3dScriptLoader', () => {
  it('has nothing to load from without the address of the bundle', () => {
    expect(map3dScriptLoader(null, '1.0.0')).toBeNull();
    expect(
      map3dScriptLoader(document.createElement('script'), '1.0.0')
    ).toBeNull();
  });

  it('loads the script next to the bundle, once', async () => {
    const load = map3dScriptLoader(
      bundle('https://cdn.test/static/main.js?x=1', 'abc'),
      '1.2.3'
    )!;
    const first = load();
    const second = load();
    const [script, ...others] = added();
    expect(others).toHaveLength(0);
    expect(script.src).toBe('https://cdn.test/static/bukazu-map3d.js?v=1.2.3');
    expect(script.nonce).toBe('abc');

    window.BukazuMap3d = module;
    script.dispatchEvent(new Event('load'));
    await expect(first).resolves.toBe(module);
    await expect(second).resolves.toBe(module);
  });

  it('can try again after the script failed', async () => {
    const load = map3dScriptLoader(bundle('https://cdn.test/a.js'), '1')!;
    const first = load();
    added()[0].dispatchEvent(new Event('error'));
    await expect(first).rejects.toThrow('bukazu-map3d.js did not load');
    expect(added()).toHaveLength(0);

    // Something else is served under that name.
    const second = load();
    added()[0].dispatchEvent(new Event('load'));
    await expect(second).rejects.toThrow('bukazu-map3d.js did not load');
  });
});
