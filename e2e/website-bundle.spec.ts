import { test, expect, Page } from '@playwright/test';
import { interceptPortalConfig } from './fixtures/portal-config';
import { siteGlb } from './fixtures/site-glb';

/**
 * End-to-end coverage for the built `portal.website.js` bundle.
 *
 * The unit tests exercise `src/website.ts` with the portal and the stylesheet
 * mocked out, so they cannot see the properties that only exist after Vite has
 * run: the IIFE wrapper, the global name, the injected stylesheet, and the fact
 * that every dependency is bundled in. Those are what this spec covers.
 *
 * The fixtures are served by `scripts/serve-static.mjs` (see the second
 * `webServer` entry in playwright.config.ts), because the Vite dev server would
 * transform the bundle instead of serving it verbatim.
 */

const STATIC_BASE = 'http://localhost:4174';
const STYLE_ID = 'bukazu-portal-styles';

/** Keeps the tests independent of the live API. */
async function stubApi(page: Page): Promise<void> {
  await page.route('**/api.bukazu.com/**', (route) => route.abort());
}

test.describe('portal.website.js', () => {
  test('injects its stylesheet without a link tag', async ({ page }) => {
    await stubApi(page);
    await page.goto(`${STATIC_BASE}/e2e/fixtures/website.html`);

    const styles = page.locator(`style#${STYLE_ID}`);
    await expect(styles).toHaveCount(1);

    // The page itself loads no stylesheet, so the portal CSS can only come
    // from the bundle.
    await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(0);

    const cssLength = await styles.evaluate(
      (element) => element.textContent?.length ?? 0
    );
    expect(cssLength).toBeGreaterThan(5000);
  });

  test('stamps the injected style element with the package version', async ({
    page
  }) => {
    await stubApi(page);
    await page.goto(`${STATIC_BASE}/e2e/fixtures/website.html`);

    const version = await page
      .locator(`style#${STYLE_ID}`)
      .getAttribute('data-bukazu-version');
    const exposedVersion = await page.evaluate(
      () =>
        (window as unknown as { BukazuPortal: { version: string } })
          .BukazuPortal.version
    );

    expect(version).toBe(exposedVersion);
  });

  test('the injected styles are applied by the browser', async ({ page }) => {
    await stubApi(page);
    await page.goto(`${STATIC_BASE}/e2e/fixtures/website.html`);

    const hasPortalRules = await page.evaluate(() =>
      Array.from(document.styleSheets).some((sheet) => {
        try {
          return Array.from(sheet.cssRules).some((rule) =>
            rule.cssText.includes('#bukazu-app')
          );
        } catch {
          return false;
        }
      })
    );

    expect(hasPortalRules).toBe(true);
  });

  test('exposes init, mountPortal and version on the global', async ({
    page
  }) => {
    await stubApi(page);
    await page.goto(`${STATIC_BASE}/e2e/fixtures/website.html`);

    const api = await page.evaluate(() => {
      const globalApi = (window as unknown as { BukazuPortal: object })
        .BukazuPortal;
      return Object.keys(globalApi).sort();
    });

    expect(api).toEqual(
      expect.arrayContaining(['init', 'mountPortal', 'version'])
    );
  });

  test('mounts the portal without any other script', async ({ page }) => {
    await stubApi(page);
    await page.goto(`${STATIC_BASE}/e2e/fixtures/website.html`);

    // Rendering anything at all proves the dependencies are inside the bundle:
    // the fixture loads no other script.
    await expect(page.locator('#bukazu-app > *')).not.toHaveCount(0);
  });

  test('mounts on an id-only host element', async ({ page }) => {
    await stubApi(page);
    await page.goto(`${STATIC_BASE}/e2e/fixtures/website-id-only.html`);

    await expect(page.locator('#bukazu-app > *')).not.toHaveCount(0);
  });

  test('loading the bundle twice injects one style and mounts once', async ({
    page
  }) => {
    await stubApi(page);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    await page.goto(`${STATIC_BASE}/e2e/fixtures/website-double.html`);

    await expect(page.locator(`style#${STYLE_ID}`)).toHaveCount(1);
    await expect(page.locator('.bukazu-app > *')).toHaveCount(1);

    // A later copy must leave the portal that is there alone, not replace it.
    const portal = page.locator('.bukazu-app > *');
    await portal.evaluate((node) => node.setAttribute('data-first', ''));
    await page.addScriptTag({ url: `${STATIC_BASE}/build/portal.website.js` });
    await expect(page.locator('.bukazu-app > [data-first]')).toHaveCount(1);
    expect(pageErrors).toEqual([]);
  });

  test('reports errors to the Sentry DSN from the attribute', async ({
    page
  }) => {
    await stubApi(page);
    let envelopeSent = false;
    await page.route('**/*.ingest.sentry.io/**', (route) => {
      envelopeSent = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{}'
      });
    });

    await page.goto(`${STATIC_BASE}/e2e/fixtures/website-sentry.html`);

    await expect.poll(() => envelopeSent, { timeout: 15000 }).toBe(true);
  });
});

test.describe('the 3D campground map', () => {
  const MODEL = 'https://api.bukazu.com/model.glb';

  async function openMap(page: Page, modelUrl: string | null): Promise<void> {
    const pitch = (id: string, x: number) => ({
      id,
      object_code: `TYPE-${id}`,
      instance_id: 1,
      x,
      y: 50,
      name: `Pitch ${id}`,
      house_type: 'camping_place'
    });
    const headers = { 'access-control-allow-origin': '*' };
    await stubApi(page);
    await interceptPortalConfig(page);
    await page.route(/\/accommodations\/map\?/, (route) =>
      route.fulfill({
        headers,
        json: {
          location_id: 7,
          name: 'E2E Campground',
          image_url:
            'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"/>',
          model_url: modelUrl,
          spots: [pitch('a', 25), pitch('b', 75)],
          accommodations: ['a', 'b'].map((id) => ({
            object_code: `TYPE-${id}`,
            name: `Type ${id}`,
            properties: []
          }))
        }
      })
    );
    await page.route(MODEL, (route) =>
      route.fulfill({
        headers,
        contentType: 'model/gltf-binary',
        body: siteGlb()
      })
    );
    await page.goto(`${STATIC_BASE}/e2e/fixtures/website-map.html`);
    await expect(page.locator('.bu-map-spot')).toHaveCount(2);
  }

  test('loads the 3D engine only for a site with a model', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('bukazu-map3d')) scripts.push(request.url());
    });
    await openMap(page, null);
    expect(scripts).toHaveLength(0);
    await expect(page.locator('.bu-map-tools')).toBeHidden();

    await openMap(page, MODEL);
    await expect.poll(() => scripts.length).toBe(1);
    expect(scripts[0]).toContain('/build/bukazu-map3d.js?v=');
  });

  test('picks a pitch in 3D and on the flat map', async ({
    page,
    browserName
  }) => {
    test.skip(browserName !== 'chromium', 'needs WebGL without a GPU');
    await openMap(page, MODEL);
    await expect(page.locator('.bu-map-3d')).toBeVisible();
    await page.locator('.bu-map-spot').last().click();
    await expect(page.locator('.bu-map-detail')).toContainText('Pitch b');

    await page.getByRole('button', { name: 'Show flat map' }).click();
    await expect(page.locator('.bu-map-canvas img')).toBeAttached();
    await expect(page.locator('.bu-map-detail')).toContainText('Pitch b');
  });

  test('hides the pitches that do not match the filters', async ({ page }) => {
    await openMap(page, null);
    await page.locator('.bu-map-filters summary').click();
    await page.getByRole('checkbox', { name: 'Type a' }).check();
    await expect(page.locator('.bu-map-spot').first()).toBeVisible();
    await expect(page.locator('.bu-map-spot').last()).toBeHidden();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.locator('.bu-map-spot').last()).toBeVisible();
  });

  test('keeps the flat map when the 3D engine does not load', async ({
    page
  }) => {
    await page.route('**/bukazu-map3d.js*', (route) => route.abort());
    const failed = page.waitForEvent('requestfailed', (request) =>
      request.url().includes('bukazu-map3d')
    );
    await openMap(page, MODEL);
    await failed;
    await page.locator('.bu-map-spot').first().click();
    await expect(page.locator('.bu-map-detail')).toContainText('Pitch a');
    await expect(page.locator('.bu-map-3d')).toHaveCount(0);
  });
});
