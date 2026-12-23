// ESLint flat config. Run with: npm run lint
// Lenient baseline for the existing vanilla-ESM codebase; tighten over time.
export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'coverage/**',
      '**/*.min.js',
      // Generated tsc output for the npm workspace packages (git-ignored via
      // packages/*/.gitignore, rebuilt via `npm run build:domain-core`). Never source; must not be linted as such.
      'packages/*/dist/**',
      '.vite/**',
    ],
  },
  {
    files: ['**/*.{js,mjs}'],
    // ecmaVersion 'latest': the codebase uses ES2025 JSON import attributes
    // (`import x from './y.json' with { type: 'json' }`) for Node/Vite dual
    // compatibility (see src/data/threats/index.js) - 2023 cannot parse this.
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      'no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
        },
      ],
      'no-undef': 'off',
      'no-dupe-keys': 'error',
      'no-debugger': 'error',
      'no-constant-condition': ['error', { checkLoops: false }],
      'no-empty': ['warn', { allowEmptyCatch: true }],
    },
  },
  {
    // UI v2 runs only in the browser. An undefined name there breaks the boot
    // of every built release (seen: `sysName` in shell.js renderTop), while the
    // Vite dev server hides it. Browser globals and build flags are declared
    // here explicitly; any other free name is an error.
    files: ['src/ui-v2/**/*.{js,mjs}'],
    languageOptions: {
      globals: {
        document: 'readonly',
        console: 'readonly',
        MutationObserver: 'readonly',
        Node: 'readonly',
        HTMLElement: 'readonly',
        window: 'readonly',
        URL: 'readonly',
        setTimeout: 'readonly',
        CSSStyleSheet: 'readonly',
        DOMParser: 'readonly',
        queueMicrotask: 'readonly',
        Element: 'readonly',
        clearTimeout: 'readonly',
        NodeFilter: 'readonly',
        URLSearchParams: 'readonly',
        navigator: 'readonly',
        atob: 'readonly',
        Blob: 'readonly',
        location: 'readonly',
        requestAnimationFrame: 'readonly',
        ResizeObserver: 'readonly',
        sessionStorage: 'readonly',
        CustomEvent: 'readonly',
        CSS: 'readonly',
        getComputedStyle: 'readonly',
        IntersectionObserver: 'readonly',
        Image: 'readonly',
        btoa: 'readonly',
        crypto: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        indexedDB: 'readonly',
        setInterval: 'readonly',
        history: 'readonly',
        matchMedia: 'readonly',
        __RISKFANT_MCP_SERVER__: 'readonly',
      },
    },
    rules: { 'no-undef': 'error' },
  },
];
