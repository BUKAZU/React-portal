interface Window {
  __localeId__?: string;
  /** Set to `true` by the host page once the visitor consents to tracking cookies. */
  bukazuConsent?: boolean;
  /** Set by `bukazu-map3d.js`, which the website bundle loads on demand. */
  BukazuMap3d?: Pick<typeof import('./components/MapPage/map3d'), 'mountMap3d'>;
}

/**
 * Sentry DSN baked into the website build (`vite.website.config.ts`).
 * An empty string means the bundle reports nothing unless an embedder supplies
 * a `sentry-dsn` attribute.
 */
declare const __SENTRY_DSN__: string;

/** Package version baked into the website build. */
declare const __PORTAL_VERSION__: string;

declare module '*.css' {
  const content: Record<string, string>;
  export default content;
}

declare module '*.json' {
  const content: object;
  export default content;
}

declare module '*.msgpack?url' {
  const content: string;
  export default content;
}
