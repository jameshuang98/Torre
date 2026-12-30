import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage', '.claude/worktrees'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
  {
    // The stockfish package holds five builds, up to 99 MB. The app ships one.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^stockfish(?!/bin/stockfish-19-lite-single\\.(js|wasm)\\?url$)', message: 'Only the lite single-threaded build may end up in the app.' }] },
      ],
    },
  },
  {
    // Node runs scripts/ from source, so a relative import must name the .ts
    // file. tsc (nodenext) rejects a missing extension but accepts ".js".
    files: ['scripts/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^\\.{1,2}/.*\\.js$', message: 'Import the .ts file: Node runs scripts/ from source.' }] },
      ],
    },
  },
);
