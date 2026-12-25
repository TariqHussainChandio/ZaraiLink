// ESLint config used only by the reality gate's `i18n-literals` ratchet (scripts/check_reality.py, plan C phase C4).
// It runs one rule, i18next/no-literal-string in its JSX-text mode: English typed straight into a screen's markup,
// which an Urdu reader would see untranslated. `npm run lint` does not read this file, so the main lint is unchanged.
//
// The parsers and settings come from eslint-config-expo, the same as the main config, with every rule of it removed;
// inline disable comments are ignored, so a comment cannot hide a literal from the ratchet.
const expoConfig = require('eslint-config-expo/flat');
const i18next = require('eslint-plugin-i18next');

module.exports = [
  ...expoConfig.map(({ rules: _rules, ...entry }) => entry),
  {
    ignores: [
      // Generated from backend/openapi.json; never edited by hand.
      'frontend/services/api/generated/**',
      // Tests find text by its English value on purpose (plan section 3).
      '**/*.test.{ts,tsx,js,jsx}',
      '**/__tests__/**',
      '**/__mocks__/**',
      '**/testUtils/**',
    ],
  },
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' } },
  {
    files: ['frontend/**/*.{tsx,jsx}', 'App.tsx'],
    plugins: { i18next },
    rules: { 'i18next/no-literal-string': ['error', { mode: 'jsx-text-only' }] },
  },
];
