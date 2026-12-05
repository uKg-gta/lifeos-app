/* eslint-disable @typescript-eslint/no-require-imports -- this config is loaded as CommonJS */
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const tseslint = require('typescript-eslint');

module.exports = defineConfig([
  expoConfig,
  ...tseslint.configs.recommended,
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'coverage/**'],
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
]);
