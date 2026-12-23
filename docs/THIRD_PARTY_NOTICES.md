# Third-party components

Generated from `package-lock.json` and `open-core/package-lock.json` by `scripts/third-party-notices.mjs`; the tests compare this file with the lock files. The scope column says whether a component is part of the built application (Runtime-Bundle) or only used to build and test it (Build-Toolchain). Full license texts of every component inside the application are in `THIRD_PARTY_LICENSES.md` of each release package (`npm run release`); the license texts of all packages also ship with each package in `node_modules`. Inline assets with their own license files: `scripts/lib/feather.LICENSE` (Feather icons, MIT) and `scripts/vite-plugins/singlefile.LICENSE` (vite-plugin-singlefile, MIT).

License elections for dual-licensed components: dompurify (MPL-2.0 OR Apache-2.0) is used under Apache-2.0; rgbcolor (MIT OR SEE LICENSE IN FEEL-FREE.md) is used under MIT.

| Component | Version | License | Scope |
|---|---|---|---|
| @babel/runtime | 7.29.2 | MIT | Runtime-Bundle |
| @cacheable/memory | 2.2.0 | MIT | Build-Toolchain |
| @cacheable/utils | 2.5.0 | MIT | Build-Toolchain |
| @emnapi/core | 2.0.0-beta.2 | MIT | Build-Toolchain |
| @emnapi/runtime | 2.0.0-beta.2 | MIT | Build-Toolchain |
| @emnapi/wasi-threads | 2.2.0 | MIT | Build-Toolchain |
| @eslint-community/eslint-utils | 4.9.1 | MIT | Build-Toolchain |
| @eslint-community/regexpp | 4.12.2 | MIT | Build-Toolchain |
| @eslint/config-array | 0.23.6 | Apache-2.0 | Build-Toolchain |
| @eslint/config-helpers | 0.7.0 | Apache-2.0 | Build-Toolchain |
| @eslint/core | 1.2.1 | Apache-2.0 | Build-Toolchain |
| @eslint/object-schema | 3.0.5 | Apache-2.0 | Build-Toolchain |
| @eslint/plugin-kit | 0.7.3 | Apache-2.0 | Build-Toolchain |
| @humanfs/core | 0.19.2 | Apache-2.0 | Build-Toolchain |
| @humanfs/node | 0.16.8 | Apache-2.0 | Build-Toolchain |
| @humanfs/types | 0.15.0 | Apache-2.0 | Build-Toolchain |
| @humanwhocodes/module-importer | 1.0.1 | Apache-2.0 | Build-Toolchain |
| @humanwhocodes/retry | 0.4.3 | Apache-2.0 | Build-Toolchain |
| @isaacs/nonrecursive-glob-match | 1.1.0 | BlueOak-1.0.0 | Build-Toolchain |
| @keyv/bigmap | 1.3.1 | MIT | Build-Toolchain |
| @keyv/serialize | 1.1.1 | MIT | Build-Toolchain |
| @napi-rs/wasm-runtime | 1.2.6 | MIT | Build-Toolchain |
| @oxc-project/types | 0.156.0 | MIT | Build-Toolchain |
| @playwright/test | 1.64.1 | Apache-2.0 | Build-Toolchain |
| @rolldown/binding-android-arm-eabi | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-android-arm64 | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-darwin-arm64 | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-darwin-x64 | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-freebsd-x64 | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-linux-arm-gnueabihf | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-linux-arm64-gnu | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-linux-arm64-musl | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-linux-ppc64-gnu | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-linux-s390x-gnu | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-linux-x64-gnu | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-linux-x64-musl | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-openharmony-arm64 | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-wasm32-wasi | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-win32-arm64-msvc | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/binding-win32-x64-msvc | 1.2.19 | MIT | Build-Toolchain |
| @rolldown/pluginutils | 1.1.2 | MIT | Build-Toolchain |
| @tybys/wasm-util | 0.10.5 | MIT | Build-Toolchain |
| @types/esrecurse | 4.3.1 | MIT | Build-Toolchain |
| @types/estree | 1.0.9 | MIT | Build-Toolchain |
| @types/json-schema | 7.0.15 | MIT | Build-Toolchain |
| @types/pako | 2.0.4 | MIT | Build-Toolchain |
| @types/raf | 3.4.3 | MIT | Build-Toolchain |
| @types/trusted-types | 2.0.7 | MIT | Build-Toolchain |
| acorn-jsx | 5.3.2 | MIT | Build-Toolchain |
| acorn | 8.17.0 | MIT | Build-Toolchain |
| ajv | 6.15.0 | MIT | Build-Toolchain |
| balanced-match | 4.0.4 | MIT | Build-Toolchain |
| base64-arraybuffer | 1.0.2 | MIT | Runtime-Bundle |
| brace-expansion | 5.0.12 | MIT | Build-Toolchain |
| cacheable | 2.5.0 | MIT | Build-Toolchain |
| canvg | 3.0.11 | MIT | Runtime-Bundle |
| core-js | 3.49.0 | MIT | Runtime-Bundle |
| cross-spawn | 7.1.2 | MIT | Build-Toolchain |
| css-line-break | 2.1.0 | MIT | Runtime-Bundle |
| debug | 4.4.3 | MIT | Build-Toolchain |
| deep-is | 0.1.4 | MIT | Build-Toolchain |
| detect-libc | 2.1.2 | Apache-2.0 | Build-Toolchain |
| dompurify | 3.5.1 | (MPL-2.0 OR Apache-2.0) | Runtime-Bundle |
| escape-string-regexp | 4.0.0 | MIT | Build-Toolchain |
| eslint-scope | 9.1.2 | BSD-2-Clause | Build-Toolchain |
| eslint-visitor-keys | 3.4.3 | Apache-2.0 | Build-Toolchain |
| eslint-visitor-keys | 5.0.1 | Apache-2.0 | Build-Toolchain |
| eslint | 10.15.0 | MIT | Build-Toolchain |
| espree | 11.2.0 | BSD-2-Clause | Build-Toolchain |
| esquery | 1.7.0 | BSD-3-Clause | Build-Toolchain |
| esrecurse | 4.3.0 | BSD-2-Clause | Build-Toolchain |
| estraverse | 5.3.0 | BSD-2-Clause | Build-Toolchain |
| esutils | 2.0.3 | BSD-2-Clause | Build-Toolchain |
| fast-deep-equal | 3.1.3 | MIT | Build-Toolchain |
| fast-json-stable-stringify | 2.1.0 | MIT | Build-Toolchain |
| fast-levenshtein | 2.0.6 | MIT | Build-Toolchain |
| fast-png | 6.4.0 | MIT | Runtime-Bundle |
| fdir | 6.5.0 | MIT | Build-Toolchain |
| fflate | 0.8.3 | MIT | Runtime-Bundle |
| file-entry-cache | 11.1.5 | MIT | Build-Toolchain |
| find-up | 5.0.0 | MIT | Build-Toolchain |
| flat-cache | 6.1.23 | MIT | Build-Toolchain |
| flatted | 3.4.4 | ISC | Build-Toolchain |
| fsevents | 2.3.3 | MIT | Build-Toolchain |
| glob-parent | 6.0.2 | ISC | Build-Toolchain |
| hashery | 1.5.1 | MIT | Build-Toolchain |
| hookified | 1.15.1 | MIT | Build-Toolchain |
| hookified | 2.2.0 | MIT | Build-Toolchain |
| html2canvas | 1.4.1 | MIT | Runtime-Bundle |
| ignore | 5.3.2 | MIT | Build-Toolchain |
| imurmurhash | 0.1.4 | MIT | Build-Toolchain |
| iobuffer | 5.4.0 | MIT | Runtime-Bundle |
| is-extglob | 2.1.1 | MIT | Build-Toolchain |
| is-glob | 4.0.3 | MIT | Build-Toolchain |
| isexe | 2.0.0 | ISC | Build-Toolchain |
| json-schema-traverse | 0.4.1 | MIT | Build-Toolchain |
| json-stable-stringify-without-jsonify | 1.0.1 | MIT | Build-Toolchain |
| jspdf-autotable | 5.0.9 | MIT | Runtime-Bundle |
| jspdf | 4.2.1 | MIT | Runtime-Bundle |
| keyv | 5.6.0 | MIT | Build-Toolchain |
| levn | 0.4.1 | MIT | Build-Toolchain |
| lightningcss-android-arm64 | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-darwin-arm64 | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-darwin-x64 | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-freebsd-x64 | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-linux-arm-gnueabihf | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-linux-arm64-gnu | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-linux-arm64-musl | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-linux-x64-gnu | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-linux-x64-musl | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-win32-arm64-msvc | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss-win32-x64-msvc | 1.33.0 | MPL-2.0 | Build-Toolchain |
| lightningcss | 1.33.0 | MPL-2.0 | Build-Toolchain |
| locate-path | 6.0.0 | MIT | Build-Toolchain |
| minimatch | 11.0.12 | BlueOak-1.0.0 | Build-Toolchain |
| ms | 2.1.3 | MIT | Build-Toolchain |
| nanoid | 3.3.20 | MIT | Build-Toolchain |
| natural-compare | 1.4.0 | MIT | Build-Toolchain |
| optionator | 0.9.4 | MIT | Build-Toolchain |
| p-limit | 3.1.0 | MIT | Build-Toolchain |
| p-locate | 5.0.0 | MIT | Build-Toolchain |
| pako | 2.1.0 | (MIT AND Zlib) | Runtime-Bundle |
| path-exists | 4.0.0 | MIT | Build-Toolchain |
| path-key | 3.1.1 | MIT | Build-Toolchain |
| performance-now | 2.1.0 | MIT | Runtime-Bundle |
| picocolors | 1.1.1 | ISC | Build-Toolchain |
| picomatch | 4.0.7 | MIT | Build-Toolchain |
| playwright-core | 1.64.1 | Apache-2.0 | Build-Toolchain |
| playwright | 1.64.1 | Apache-2.0 | Build-Toolchain |
| postcss | 8.5.31 | MIT | Build-Toolchain |
| prelude-ls | 1.2.1 | MIT | Build-Toolchain |
| punycode | 2.3.1 | MIT | Build-Toolchain |
| qified | 0.10.1 | MIT | Build-Toolchain |
| raf | 3.4.1 | MIT | Runtime-Bundle |
| regenerator-runtime | 0.13.11 | MIT | Runtime-Bundle |
| rgbcolor | 1.0.1 | MIT OR SEE LICENSE IN FEEL-FREE.md | Runtime-Bundle |
| rolldown | 1.2.19 | MIT | Build-Toolchain |
| shebang-command | 2.0.0 | MIT | Build-Toolchain |
| shebang-regex | 3.0.0 | MIT | Build-Toolchain |
| source-map-js | 1.2.2 | BSD-3-Clause | Build-Toolchain |
| stackblur-canvas | 2.7.0 | MIT | Runtime-Bundle |
| svg-pathdata | 6.0.3 | MIT | Runtime-Bundle |
| text-segmentation | 1.0.3 | MIT | Runtime-Bundle |
| tinyglobby | 0.2.17 | MIT | Build-Toolchain |
| tslib | 2.9.1 | 0BSD | Build-Toolchain |
| type-check | 0.4.0 | MIT | Build-Toolchain |
| typescript | 5.9.3 | Apache-2.0 | Build-Toolchain |
| uri-js | 4.4.1 | BSD-2-Clause | Build-Toolchain |
| utrie | 1.0.2 | MIT | Runtime-Bundle |
| vite | 8.3.7 | MIT | Build-Toolchain |
| which | 2.0.2 | ISC | Build-Toolchain |
| word-wrap | 1.2.5 | MIT | Build-Toolchain |
| yaml | 2.9.1 | ISC | Build-Toolchain |
| yocto-queue | 0.1.0 | MIT | Build-Toolchain |
| Feather Icons | inline | MIT | Inline-Asset |
| riskfant single-file inliner (derived from vite-plugin-singlefile) | 2.3.3-riskfant.1 | MIT | Build-Toolchain |

## Developer tools (`open-core/`)

The command-line tool and the MCP server in `open-core/` have their own lock file. `yaml` is loaded at runtime and is part of the single-file MCP server `riskfant-mcp.mjs` of the release package, which carries its license text; the other packages are only used by the tests.

| Component | Version | License | Scope |
|---|---|---|---|
| yaml | 2.9.1 | ISC | Runtime (command-line tool and MCP server, bundled in riskfant-mcp.mjs) |
| ajv | 8.20.0 | MIT | Tests |
| fast-deep-equal | 3.1.3 | MIT | Tests |
| fast-uri | 3.1.9 | BSD-3-Clause | Tests |
| json-schema-traverse | 1.0.0 | MIT | Tests |
| require-from-string | 2.0.2 | MIT | Tests |
