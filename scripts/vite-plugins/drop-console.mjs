/**
 * @file scripts/vite-plugins/drop-console.mjs
 * Vite plugin: removes console and debugger statements from the production build.
 *
 * console.warn/info/error calls carry internal module tags (`[RKF-FlowEngine]`, `[RKF-Router]`,
 * ...). rkfProductionHygienePlugin neutralises console.log only and leaves the argument strings in
 * place. The minifier option `dropConsole` drops every console.* call including its arguments, so
 * the tag strings disappear as well. Console output is diagnostics only (messages for users go
 * through toasts), so nothing visible changes.
 *
 * With Rolldown and Oxc, dropping console/debugger is a minifier compress option
 * (`build.rolldownOptions.output.minify.compress`, fields `dropConsole`/`dropDebugger`).
 * `mangle` and `codegen` are set explicitly, because an object replaces the `minify: true` that
 * Vite derives from `build.minify: 'oxc'`, and full minification must stay on.
 *
 * `apply: 'build'` leaves the development server untouched: Vite sets `output.minify = false`
 * there, so console output stays available while developing. The aliased logger wrapper of a
 * dependency (`x.console.log.apply`) is no global `console` call; rkfProductionHygienePlugin strips
 * it. The key is `rolldownOptions` (not the deprecated alias `rollupOptions`), so this contribution
 * is deep-merged with build.rolldownOptions.output of the main configuration instead of replacing
 * it.
 */
export function rkfDropConsolePlugin() {
  return {
    name: 'rkf-drop-console',
    apply: 'build',
    config() {
      return {
        build: {
          rolldownOptions: {
            output: {
              minify: {
                compress: { dropConsole: true, dropDebugger: true },
                mangle: true,
                codegen: true,
              },
            },
          },
        },
      };
    },
  };
}
