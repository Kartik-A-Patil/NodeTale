import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: ['dist/**', 'src-tauri/**', 'core-rs/**', 'src/core/wasm/pkg/**', 'node_modules/**', 'eslint.config.js'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Type-aware strict rules for the app's own code.
  ...tseslint.configs.strictTypeChecked.map((config) => ({ ...config, files: ['src/**/*.{ts,tsx}'] })),
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // `onClick={() => setOpen(true)}` is the house style for handlers.
      '@typescript-eslint/no-confusing-void-expression': 'off',
      // Numbers and booleans read fine in a template string.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true, allowBoolean: true }],
      // ponytail: `!` stays allowed where a lookup is known to succeed (graph ids, refs); turn on with noUncheckedIndexedAccess.
      '@typescript-eslint/no-non-null-assertion': 'off',
      // `parentNode` is in the saved story format and React Flow still reads it;
      // renaming it would mean migrating every saved story for nothing.
      '@typescript-eslint/no-deprecated': ['error', { allow: ['parentNode'] }],
      // Async event handlers on JSX props are fine in React; everywhere else a promise must be handled.
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
      // Off: the types describe today's data, but the guards it flags protect
      // against old saves, data from other people, browsers missing an API,
      // record lookups that can miss, and flags set inside callbacks. Removing
      // them to satisfy the rule would add crashes.
      '@typescript-eslint/no-unnecessary-condition': 'off',
      // A file over this is doing too much: split it.
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      // Only the two classic, long-established hooks rules. eslint-plugin-
      // react-hooks v7's "recommended" bundles the much stricter React
      // Compiler rule suite (no ref reads during render, effect purity, etc.)
      // — this project isn't adopting the React Compiler, and several
      // deliberate patterns from this refactor (useCommandHistory/StoryRuntime
      // caching state in refs and reading them synchronously, documented in
      // their own comments) are correct designs that those rules would flag.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // The codebase leans on `any` deliberately at a few storage/IPC/DOM
      // boundaries (see Phase 2-7 notes) — not worth blocking on repo-wide.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['scripts/**/*.js'],
    languageOptions: {
      globals: globals.node,
    },
  }
);
