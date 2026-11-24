// Decision D11 (code review 2026-11-22; fu 885): ESLint for the React hooks rules ONLY, no style rules. `rules-of-hooks` is an
// error in the build gate (`npm run build`). `exhaustive-deps` is OFF here: many effect dependency lists are deliberately
// partial and commented, so it is run as a one-off report (`npm run lint:deps`) and triaged, never a gate.
// TypeScript 7 no longer ships the JavaScript API `@typescript-eslint/parser` needs, so Babel's parser reads TypeScript
// (types are only parsed; nothing here type-checks: `tsc -b` does that).
import babelParser from '@babel/eslint-parser';
import reactHooks from 'eslint-plugin-react-hooks';

const babel = (plugins) => ({
  parser: babelParser,
  parserOptions: {
    requireConfigFile: false,
    // With no config file, @babel/eslint-parser parses directly with `parserOpts.plugins` (presets are not applied there):
    // `typescript`, plus `jsx` for .tsx only — a .ts file's generic arrow `<T,>(x) =>` would read as JSX.
    babelOptions: { babelrc: false, configFile: false, parserOpts: { plugins } },
  },
});
const hooksOnly = {
  linterOptions: { reportUnusedDisableDirectives: 'off' },
  plugins: { 'react-hooks': reactHooks },
  rules: {
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'off',
  },
};

export default [
  { ignores: ['dist/**', 'node_modules/**', 'tmp/**'] },
  { files: ['src/**/*.ts'], languageOptions: babel(['typescript']), ...hooksOnly },
  { files: ['src/**/*.tsx'], languageOptions: babel(['typescript', 'jsx']), ...hooksOnly },
];
