/** @jest-config-loader ts-node */

import type { Config } from 'jest';

const config: Config = {
  verbose: true,
  testEnvironment: 'jsdom',
  // Constants that `vite.website.config.ts` supplies through `define`; Jest has
  // no equivalent, so they are declared as globals here.
  globals: {
    __SENTRY_DSN__: '',
    __PORTAL_VERSION__: '0.0.0-test'
  },
  setupFiles: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '\\.css$': '<rootDir>/src/__mocks__/fileMock.ts',
    '\\.msgpack\\?url$': '<rootDir>/src/__mocks__/urlMock.ts'
  },
  testMatch: [
    '<rootDir>/src/**/__tests__/**/*.{ts,tsx}',
    '<rootDir>/src/**/*.{spec,test}.{ts,tsx}'
  ],
  collectCoverage: true,
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/__mocks__/**',
    '!src/**/*.{svg,d}.{ts,tsx}'
  ],
  coverageDirectory: './coverage',
  coverageProvider: 'v8',
  coverageReporters: ['text', 'lcov', 'json-summary'],
  coverageThreshold: {
    // These values reflect the current measured baseline. Any PR that causes
    // overall coverage to drop below these floors will fail CI, enforcing a
    // regression floor. Raise these values as coverage improves.
    global: {
      lines: 89,
      statements: 89,
      functions: 82,
      branches: 87
    }
  },
  // Allow Babel to transform the ESM-only `ky` package and the addons of
  // `three` so Jest (CommonJS) can require them without a native ESM runner.
  transformIgnorePatterns: ['/node_modules/(?!(ky|three)/)']
};

export default config;
