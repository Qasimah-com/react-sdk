import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', 'node_modules/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['packages/**/*.{ts,tsx}', 'demo/src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ['packages/qasimha-react/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', 'localStorage', 'sessionStorage', 'eval'],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'innerHTML is banned in the SDK.' },
        { property: 'cookie', message: 'The SDK stores nothing.' },
      ],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
    },
  },
  {
    files: ['*.{js,ts}', 'demo/*.ts', 'e2e/**/*.ts', 'scripts/**/*.mjs', 'packages/*/tsup.config.ts'],
    languageOptions: { globals: globals.node },
  },
);
