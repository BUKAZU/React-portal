# Agents

## Project Overview

`bukazu-portal-react` is a TypeScript web component library that embeds the Bukazu booking portal (calendar, search, and reviews modules) into a website or application. The portal itself is plain TypeScript (`src/portal.ts`). The npm package publishes it as a React component through a thin wrapper (`src/index.ts` and `src/components/PlainViewHost.ts`); the website bundle (`src/website.ts`) contains no React.

## Language

All source code must be written in **TypeScript**. JavaScript files are not acceptable for new code. The TypeScript compiler is configured in `tsconfig.json` with `strict: true`; all code must satisfy strict type-checking with no `any` types unless absolutely unavoidable and explicitly justified with a comment. Note that `tsconfig.json` also has `allowJs: true` enabled **only** to support existing legacy JavaScript and necessary interop; do **not** add new `.js` source files, and prefer migrating any touched legacy JavaScript to TypeScript.

## Testing

All code must be covered by specs. Tests are written with **Jest** (configured in `jest.config.ts`) and run with:

```bash
npm test
```

- Every new module, component, utility, or helper must have a corresponding test file placed in a `__tests__` directory alongside the source file.
- Tests should cover all exported functions and component behaviour, including edge cases.
- Coverage is collected from `src/**/*.{ts,tsx}` and reported in `./coverage`. **Every file you touch or add must reach 100 % coverage** (lines, statements, functions, and branches). A global `coverageThreshold` is enforced in CI — any pull request that causes overall coverage to drop will fail the build.

## Code Style

- Code formatting is handled by **Prettier** (`.prettierrc`).
- Linting is handled by **ESLint** (`eslint.config.mjs`, flat config).
- Before committing, run:

  ```bash
  npx eslint "src/**/*.{ts,tsx}"
  npx prettier "src/**/*.{ts,tsx,css}" --check
  ```

## Future Direction

The codebase has moved from React to **plain TypeScript** (using web standards). Only the thin wrapper for npm users, and some older tests, still use React. When making changes:

- Do not use React outside that wrapper and its tests.
- Avoid adding new React-only libraries.
- Where practical, write business logic in framework-agnostic TypeScript modules so they stay independent of the wrapper.
