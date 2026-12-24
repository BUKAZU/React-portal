import js from '@eslint/js';
import babelParser from '@babel/eslint-parser';
import react from 'eslint-plugin-react';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-plugin-prettier';
import globals from 'globals';
import { createRequire } from 'node:module';

// eslint-plugin-react's `version: 'detect'` calls context.getFilename(), which
// ESLint 10 removed, so resolve the installed React version ourselves.
const reactVersion = createRequire(import.meta.url)(
  'react/package.json'
).version;

export default [
  {
    ignores: ['build/', 'coverage/', 'node_modules/']
  },
  js.configs.recommended,
  react.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    plugins: {
      prettier
    },
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          configFile: './babel.config.json'
        },
        ecmaFeatures: {
          jsx: true
        }
      },
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2021
      }
    },
    settings: {
      react: {
        version: reactVersion
      }
    },
    rules: {
      strict: 0,
      'no-console': 'warn',
      quotes: ['warn', 'single'],
      'prettier/prettier': 'warn'
    }
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-redeclare': 'off',
      'react/prop-types': 'off',
      'react/display-name': 'off'
    }
  },
  {
    files: ['**/__tests__/**/*.{js,ts,tsx}', '**/*.{test,spec}.{js,ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.jest
      }
    }
  }
];
