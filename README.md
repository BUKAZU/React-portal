# bukazu-portal-react

Embeds the [Bukazu](https://www.bukazu.com) booking portal — calendar, search, and reviews modules — into any website. The npm package offers it as a React component; the [website build](#direct-website-usage-no-bundler-required) needs no React.

---

## What is Bukazu?

[Bukazu](https://www.bukazu.com) is an online booking and property-management platform for holiday rentals. It provides a fully-managed back-end (availability calendars, pricing, booking forms, guest reviews) and exposes that data through a REST API. This library is the official front-end component that lets you surface Bukazu data on your own website without building the UI from scratch.

### Modules included

| Module | Description |
|--------|-------------|
| **Calendar** | Interactive availability calendar with arrival/departure highlighting, pricing, discount indicators, and an embedded booking form |
| **Search** | Filterable property search with grid/list view, pagination, and customisable filter fields |
| **Reviews** | Display guest reviews and aggregate score for a specific property |
| **Articles** | Search, order and pay for extras (rentals, products, services) |

---

## Installation

```bash
npm install bukazu-portal-react
```

Then import the bundled stylesheet once in your application entry point:

```js
import 'bukazu-portal-react/index.css';
```

---

## Quick Start

The default export is the `Portal` component. Pass your **portal code** (and optionally an **object code**) to load the correct module.

```tsx
import Portal from 'bukazu-portal-react';
import 'bukazu-portal-react/index.css';

function App() {
  return (
    <Portal
      portalCode="YOUR_PORTAL_CODE"
      objectCode="YOUR_OBJECT_CODE"
      locale="en"
    />
  );
}
```

---

## Usage by Module

### Calendar (availability + booking form)

Render the calendar for a specific property by supplying both `portalCode` and `objectCode`. No `pageType` is needed — the calendar is the default when an `objectCode` is present.

```tsx
<Portal
  portalCode="YOUR_PORTAL_CODE"
  objectCode="YOUR_OBJECT_CODE"
  locale="en"
/>
```

### Campground map

Guests pick their own pitch on the map of a camping or holiday park, see which
pitches are free for their dates and what they cost, and book that pitch. Pass
`pageType="map"` with the object code of any accommodation on that site:

```tsx
<Portal
  portalCode="YOUR_PORTAL_CODE"
  objectCode="YOUR_OBJECT_CODE"
  pageType="map"
  locale="en"
/>
```

With the website bundle, set `page="map"` and `object-code` on the host element.
The map itself is uploaded, and the pitches placed on it, on the location in
Bukazu.

Guests can filter the pitches on their type and features. Only features that some
types have and others do not are offered. A picked pitch has a calendar to choose
the dates in. Availability per day is known per accommodation: when several
pitches belong to one, the calendar shows the days on which any of them is free,
and the map tells whether the picked pitch is free for the chosen dates.

When the location also has a 3D model, the map turns into one that can be turned
and zoomed. Its code is loaded only then: the npm package loads it as a chunk,
the website bundle as `bukazu-map3d.js` from the folder `portal.website.js` came
from. If you host the bundle yourself, put both files in the same folder;
without the second one guests get the flat map, as they do in a browser that
cannot draw 3D. A Content-Security-Policy has to allow `'wasm-unsafe-eval'` in
`script-src`, `blob:` in `img-src` and `connect-src`, and the host of the model
in `connect-src`.

### Articles together with an accommodation

When a house has add-on articles, the booking form shows an "Extras for your
stay" section. They are priced, booked and paid with the accommodation. Only
articles with a category are offered.

### Articles (rent or order extras)

```tsx
<Portal portalCode="YOUR_PORTAL_CODE" pageType="articles" locale="en" />
```

With the website bundle, set `page="articles"` on the host element. Guests can
order several articles at once. The page needs the articles feature on your
Bukazu account. After payment the guest returns to the same URL with a
`bu_order` parameter, which shows the order status. Payment only works on an
`https` page on the domain configured for your portal site.

### Search

Render the property search page by omitting `objectCode`. You can pre-populate filter values via the `filters` prop.

```tsx
<Portal
  portalCode="YOUR_PORTAL_CODE"
  locale="en"
  filters={{
    persons_min: '2',
    arrival_date: '2024-07-01',
    departure_date: '2024-07-14'
  }}
/>
```

### Reviews

Render the reviews page for a specific property by passing `objectCode` together with `pageType="reviews"`.

```tsx
<Portal
  portalCode="YOUR_PORTAL_CODE"
  objectCode="YOUR_OBJECT_CODE"
  pageType="reviews"
  locale="en"
/>
```

---

## Direct website usage (no bundler required)

If you are not using a JavaScript bundler or a React application, you can use the self-contained **website build** instead. This single file includes every dependency and the stylesheet, and contains no React — drop it into your page and add a `<div>` with the right attributes.

### 1. Download or reference the file

After installing the package, copy the file from the package (or reference it from a CDN/local path):

- `node_modules/bukazu-portal-react/build/portal.website.js`

The bundle injects its own `<style>` element, so no stylesheet link is required. A companion `node_modules/bukazu-portal-react/build/portal.website.css` is published as well, for pages whose Content-Security-Policy forbids inline styles (`style-src` without `'unsafe-inline'`).

### 2. Add a host element

Place a `<div class="bukazu-app">` with the following HTML attributes wherever you want the portal to appear:

| Attribute | Required | Description |
|-----------|----------|-------------|
| `portal-code` | ✅ | Your Bukazu portal identifier |
| `object-code` | — | Property code (omit for the Search module) |
| `page` | — | `"reviews"`, `"map"` (campground map) or `"articles"` |
| `language` | — | Locale: `en` \| `nl` \| `de` \| `fr` \| `es` \| `it`, or a full BCP-47 tag such as `nl-NL` (default: `en`) |
| `filters` | — | JSON-encoded filters object (see filter keys in the props table below) |
| `sentry-dsn` | — | Sentry DSN for error reporting. Defaults to the DSN baked into the bundle; pass `off` to disable reporting |

The host element is found by the `bukazu-app` class. Pages that carry no such
element fall back to a single element with `id="bukazu-app"`, which is what older
embed snippets use.

### 3. Include the script and stylesheet

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>My website</title>
  </head>
  <body>

    <!-- Calendar for a specific property -->
    <div class="bukazu-app"
         portal-code="YOUR_PORTAL_CODE"
         object-code="YOUR_OBJECT_CODE"
         language="en">
    </div>

    <!-- Property search page -->
    <div class="bukazu-app"
         portal-code="YOUR_PORTAL_CODE"
         language="en">
    </div>

    <script src="portal.website.js"></script>
  </body>
</html>
```

The script automatically initialises every `.bukazu-app` element it finds on the page when the DOM is ready. Multiple portals on the same page are supported, and loading the bundle twice is harmless — it re-renders the existing portals rather than mounting duplicates.

For advanced use the bundle exposes `BukazuPortal.init()`, `BukazuPortal.mountPortal(element)` and `BukazuPortal.version` as globals, so you can mount a portal into an element you inserted after page load.

---

## Deploying the website bundle

The hosted copy of the website bundle that embedder sites load as `/static/main.js` is deployed to S3 from this repository by the **Deploy to S3** workflow (`.github/workflows/deploy-s3.yml`). The bucket layout is fixed and unhashed:

| Bucket key | Source |
|------------|--------|
| `static/main.js` | `build/portal.website.js` |
| `static/main.css` | `build/portal.website.css` |
| `static/bukazu-map3d.js` | `build/bukazu-map3d.js` (loaded by `main.js` for a campground with a 3D model) |
| `index.html`, `search.html`, `calendar.html`, `reviews.html` | `deploy/*.html` (preview pages: an index linking to one page per portal type) |

`npm run deploy:assemble` builds that tree locally into `dist-deploy/` from an existing `build/` (pass `--source <dir>` to use another bundle directory).

There are two ways a deploy happens:

- **Production, automatic.** When a version-bump PR is merged, the *Release npm package* workflow publishes to npm and then calls *Deploy to S3* with the exact bundle it just published. Prereleases (`x.y.z-beta.n`) are never deployed automatically. Production deploys also purge the Cloudflare cache.
- **Manual.** In the Actions tab run *Deploy to S3*, pick `staging` or `production`, and either leave *version* empty to build the selected branch (the usual way to put `master` on staging) or fill in a published npm version to redeploy or roll back.

Credentials and bucket names are not in the repository. They live in the GitHub Environments `production` and `staging` as secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `S3_BUCKET`, and for production additionally `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_AUTH_KEY`. The Sentry DSN comes from the repository variable `BUKAZU_SENTRY_DSN`. This replaces the former `portaldeploy` GitLab project.

---

## Props

| Prop | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `portalCode` | `string` | ✅ | — | Your Bukazu portal identifier. Find it in your Bukazu back-office. |
| `objectCode` | `string` | — | — | The property code. Required for the Calendar, Reviews and Map modules. |
| `pageType` | `string` | — | — | `"reviews"`, `"map"` (campground map) or `"articles"`. `"reviews"` and `"map"` also need an `objectCode`. Omit it for the calendar and search modules. |
| `locale` | `string` | — | `"en"` | Display language. Supported values: `en`, `nl`, `de`, `fr`, `es`, `it`. |
| `filters` | `FiltersType` | — | `{}` | Pre-set filter values for the Search module (see below). |
| `api_url` | `string` | — | `https://api.bukazu.com` | Override the API origin (useful for staging environments). Only the origin is used, so an old `.../graphql` URL keeps working. |

### `filters` object

All filter keys are optional strings/arrays.

| Key | Type | Description |
|-----|------|-------------|
| `arrival_date` | `string` | Pre-selected arrival date (`YYYY-MM-DD`) |
| `departure_date` | `string` | Pre-selected departure date (`YYYY-MM-DD`) |
| `persons_min` | `string` | Minimum number of persons |
| `persons_max` | `string` | Maximum number of persons |
| `bedrooms_min` | `string` | Minimum number of bedrooms |
| `bathrooms_min` | `string` | Minimum number of bathrooms |
| `weekprice_max` | `string` | Maximum weekly price |
| `countries` | `any` | Filter by country |
| `regions` | `any` | Filter by region |
| `cities` | `string` | Filter by city |
| `properties` | `any[]` | Filter by property characteristics |
| `extra_search` | `string` | Free-text search term |

---

## Colour Customisation

Colours are defined in your Bukazu back-office and applied automatically as CSS custom properties on the page root. You can also override them in your own stylesheet:

```css
:root {
  --bukazu-button:      #0055a5;  /* primary action button  */
  --bukazu-button_cta:  #e94e1b;  /* call-to-action button  */
  --bukazu-arrival:     #c8f5c8;  /* arrival day highlight  */
  --bukazu-departure:   #ffd6d6;  /* departure day highlight */
  --bukazu-booked:      #d6d6d6;  /* booked / unavailable   */
  --bukazu-cell:        #f0f8ff;  /* available day cell     */
  --bukazu-discount:    #fff3cd;  /* discounted price cell  */
}
```

---

## Supported Languages

Pass one of the following BCP-47 locale codes to the `locale` prop:

| Code | Language |
|------|----------|
| `en` | English (default) |
| `nl` | Dutch |
| `de` | German |
| `fr` | French |
| `es` | Spanish |
| `it` | Italian |

---

## Integration Troubleshooting

The component performs basic validation on startup and will display an error message in place of the portal if any of the following conditions are detected.

### Common errors

| Symptom | Cause | Solution |
|---------|-------|----------|
| *"No portal code is specified"* | `portalCode` prop is missing or empty | Supply the portal code from your Bukazu back-office |
| *"Invalid locale"* | An unsupported locale string was passed | Use one of: `en`, `nl`, `de`, `fr`, `es`, `it` |
| *"is not a valid page"* | `pageType` has an unrecognised value | Use `"reviews"`, `"map"` or `"articles"`, or omit the prop for the calendar and search modules. `"map"` also needs an `objectCode` |
| Blank / nothing rendered | CSS stylesheet not imported | Add `import 'bukazu-portal-react/index.css'` to your entry point |
| API errors in the console | Invalid portal or object code | Double-check the codes in your Bukazu back-office |

### Reporting Issues

If you encounter a bug or have a feature request, please [open an issue](https://github.com/BUKAZU/React-portal/issues) on GitHub and include:

1. The version of `bukazu-portal-react` you are using (`npm list bukazu-portal-react`)
2. Your React version
3. A minimal reproducible example
4. Any console errors or network errors from the browser DevTools

---

## Bundle Analysis

The production build uses [Terser](https://terser.org/) for advanced minification (with console/debugger stripping and Safari 10 mangling compatibility) and reports gzip sizes for all output files.

To generate an interactive visual bundle report, run:

```bash
npm run build:analyze
```

This builds the library with `ANALYZE=true`, which activates [`rollup-plugin-visualizer`](https://github.com/btd/rollup-plugin-visualizer) and writes a `build/stats.html` report. The report opens automatically in your browser and shows the size breakdown of every module in the bundle (including gzip and Brotli sizes), making it easy to identify large dependencies that are candidates for further size reduction.

---

## License

MIT © [Bukazu](https://www.bukazu.com)

