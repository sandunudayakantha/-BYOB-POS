import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import boundaries from 'eslint-plugin-boundaries';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'scripts/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        URL: 'readonly',
        Blob: 'readonly',
        File: 'readonly',
        FileReader: 'readonly',
        FormData: 'readonly',
        Image: 'readonly',
        Event: 'readonly',
        KeyboardEvent: 'readonly',
        HTMLElement: 'readonly',
        HTMLInputElement: 'readonly',
        HTMLSelectElement: 'readonly',
        HTMLTextAreaElement: 'readonly',
        getComputedStyle: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        alert: 'readonly',
        confirm: 'readonly',
        process: 'readonly',
      },
    },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooks,
      boundaries,
    },
    settings: {
      react: { version: 'detect' },
      'boundaries/elements': [
        { type: 'atm', pattern: 'src/atomic/atm.*' },
        { type: 'mol', pattern: 'src/atomic/mol.*' },
        { type: 'obj', pattern: 'src/atomic/obj.*' },
        { type: 'org', pattern: 'src/atomic/org.*' },
        { type: 'app-core', pattern: 'src/app/core/**' },
        { type: 'app-models', pattern: 'src/app/models/**' },
        { type: 'app-data', pattern: 'src/app/data/**' },
        { type: 'app-domain', pattern: 'src/app/domain/**' },
        { type: 'app-ui', pattern: ['src/app/components/**', 'src/app/pages/**', 'src/layouts/**'] },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-hooks/set-state-in-effect': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          rules: [
            { from: { type: 'atm' }, disallow: [{ to: { type: ['mol', 'obj', 'org', 'app-core', 'app-models', 'app-data', 'app-domain', 'app-ui'] } }] },
            { from: { type: 'mol' }, disallow: [{ to: { type: ['obj', 'org', 'app-core', 'app-models', 'app-data', 'app-domain', 'app-ui'] } }] },
            { from: { type: 'obj' }, disallow: [{ to: { type: ['org', 'app-core', 'app-models', 'app-data', 'app-domain', 'app-ui'] } }] },
            { from: { type: 'org' }, disallow: [{ to: { type: ['app-data', 'app-domain', 'app-ui'] } }] },
            { from: { type: 'app-models' }, disallow: [{ to: { type: ['app-data', 'app-domain', 'app-ui', 'app-core'] } }] },
            { from: { type: 'app-data' }, disallow: [{ to: { type: ['app-domain', 'app-ui'] } }] },
            { from: { type: 'app-domain' }, disallow: [{ to: { type: ['app-ui'] } }] },
            { from: { type: 'app-ui' }, disallow: [{ to: { type: ['app-data'] } }] },
          ],
        },
      ],
    },
  },
  // Enforce Atomic-only UI & DDD boundaries inside feature components, pages, and layouts
  {
    files: ['src/app/components/**/*.{jsx,tsx}', 'src/app/pages/**/*.{jsx,tsx}', 'src/layouts/**/*.{jsx,tsx}'],
    rules: {
      'react/forbid-elements': [
        'error',
        {
          forbid: [
            { element: 'button', message: 'Use <Button> from @/atomic/atm.button instead of raw <button>.' },
            { element: 'input', message: 'Use <Input>, <SearchBar>, or <FormInput> instead of raw <input>.' },
            { element: 'select', message: 'Use <Select> or <FormSelect> instead of raw <select>.' },
            { element: 'textarea', message: 'Use <Textarea> or <FormTextarea> instead of raw <textarea>.' },
            { element: 'table', message: 'Use <DataTable> from @/atomic/obj.data-table instead of raw <table>.' },
          ],
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'axios', message: 'UI must not call axios directly. Use a DDD domain use-case.' },
            { name: '@/services/api', message: 'UI must not call @/services/api directly. Use a DDD domain use-case.' },
            { name: '@/components/Modal', message: 'Import Modal from @/atomic/obj.modal instead.' },
            { name: '@/components/Badge', message: 'Import Badge from @/atomic/atm.badge instead.' },
            { name: '@/components/DataTable', message: 'Import DataTable from @/atomic/obj.data-table instead.' },
            { name: '@/components/FormFields', message: 'Import Input/Select/Textarea from @/atomic/* instead.' },
          ],
        },
      ],
    },
  },
  // Vitest & test setup globals
  {
    files: ['src/tests/**/*.{js,jsx,ts,tsx}', 'src/__tests__/**/*.{js,jsx,ts,tsx}', 'src/**/*.test.{js,jsx,ts,tsx}'],
    languageOptions: {
      globals: {
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        vi: 'readonly',
        global: 'readonly',
      },
    },
  }
);
