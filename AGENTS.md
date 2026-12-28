# Working in this repo

See [`README.md`](README.md) for what is in here.

## Commands

```sh
pnpm install ## Also downloads the right version of Node.js
pnpm lint    ## Runs all linters, use `pnpm lint:<name>` for a single one
pnpm fix     ## Applies autofixes, use `pnpm fix:<name>` for a single one
pnpm test    ## Runs all tests
```

`pnpm fix` includes `fix:knip`, which deletes files that nothing imports, even uncommitted ones.

CI runs the same scripts, one step per linter, so that each failure comes with a hint.
The pre-commit hook only runs markdownlint and Prettier.

`pnpm build` does nothing at the moment, because all packages are published as source files.

## ESLint configs

- General TypeScript rules go to `eslint-config-base`.
  Rules for Next.js, React and Tailwind CSS go to `eslint-config-next`, which includes the base config.
- Use `warn` for code style and `error` for what is likely to break at runtime (a few older rules differ).
  Wrap stylistic presets in `replaceErrorWithWarn`.
  Both levels fail `pnpm lint`.
- When turning a rule off, say why in a comment next to it.
- A later block overrides an earlier one.
  If it passes options to a rule, they replace the earlier ones entirely, so carry them over (see `ruleArgsForNoRestrictedSyntax` in `eslint-config-next`).
- Tests cover decisions made in this repo, not the behavior of plugins.
  Most plugin updates are automerged, so avoid snapshots, rule counts and plugin messages.
- `typescript` is an alias for version 6 on purpose, because typescript-eslint needs its API.
  `tsc` comes from `@typescript/native`.

Only the two ESLint config packages are linted with ESLint, each with its own config.
Files in the repo root and `.changeset` are type-checked, but not linted with ESLint.

## Changesets and releases

Add a changeset when users of a published package can notice the change, which includes its README.
Run `pnpm changeset`, or `pnpm changeset add -m "Message" --patch <package>` to avoid prompts.
Tests, tooling, CI, skills and the Renovate preset do not need one.

After a merge to `main`, the release workflow opens or updates the “Version packages” pull request.
Its CI does not start by itself: approve the workflow run on the pull request page, because `Lint` and `Test` are required.
Merging it publishes to npm, so versions and `CHANGELOG.md` files are never edited by hand.
All `eslint-config-*` packages share one version.

Renovate does not add changesets, so a raised version range in `dependencies` waits for the next release of that package.
Add a changeset by hand if users need it sooner.

## Shared Renovate preset

Other repos consume `renovate-preset.json` from `main`, so a change there affects them on their next Renovate run.
Explain the reason for each rule in its `description`.

## Conventions

- Commit and pull request titles are in the imperative mood and sentence case, without prefixes like `feat:`.
- Pull requests are squashed: the title becomes the commit message and the description is dropped.
- Markdown files have one sentence per line.
- Words unknown to CSpell go to `cspell-words.txt`; `pnpm fix:cspell-words` puts them in order.

## Adding things

List new packages and skills in `README.md`.

- **Package:** create `packages/<name>` with `package.json`, `README.md` and the entry file, using an existing package as an example.
  Scripts called `lint:eslint`, `lint:tsc` and `test` are picked up by the root ones.
  The release workflow has no npm token, so trusted publishing needs to be set up in the package settings on the npm website.
- **Skill:** create `skills/<name>/SKILL.md` with `name` and `description` in the front matter.
