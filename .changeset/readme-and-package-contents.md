---
"@kachkaev/eslint-config-base": patch
"@kachkaev/eslint-config-next": patch
---

Improve setup instructions and package contents

- READMEs: `eslint.config.ts` needs `jiti` with any Node.js version, and recent versions of NPM, PNPM and Yarn need a setting that allows git-hosted dependencies for now (see [#347](https://github.com/kachkaev/reusable-stuff/issues/347)).
- Config blocks defined in these packages now have readable names, which are shown in the ESLint config inspector.
- `generateConfigsForReact` in `@kachkaev/eslint-config-next` is deprecated, because it has always returned an empty array.
- Internal files (`eslint.config.ts` and `tsconfig.json`) are no longer published.
