# Repository Guidelines

## Project Structure & Module Organization

Check the repository tree and module manifests to locate source code, tests, and
assets. Keep changes within the responsible module and follow existing boundaries.


## Build, Test, and Development Commands

Use build, test, and local development commands documented in the README,
package scripts, or build configuration. Explain each command's purpose before
running it; do not invent commands.


## Coding Style & Naming Conventions

Follow existing indentation, language conventions, and naming patterns in the
affected module. Use its configured formatter and linter with the relevant shared guides.


## Testing Guidelines

Use the repository's test frameworks and test naming conventions. Run checks
appropriate to the change and follow configured coverage requirements. Report
actual results and any checks you could not run.

## Design System

`DESIGN.md` defines the site's colour, type, spacing, shape and component rules, and
`src/app/styles/global.css` holds the matching tokens. Read it before changing site chrome
styles. Use token names (`text-caption`, `bg-field`, `rounded-control`), not raw values; reuse
`src/shared/ui/primitives/` for buttons and links. `src/app/styles/designTokens.test.ts`
enforces this.

## Languages

The site has Korean pages at the existing addresses and English pages under `/en/`. Each
language gets its own router basename (`src/main.tsx`), so routes and `Link`s stay
language-neutral; switching languages is a full page load.

- Site copy lives in `src/shared/i18n/messages.ts`; read it with `useMessages()`. Add a key to
  both languages; the type makes English fill every Korean key, and
  `src/shared/i18n/locale.test.ts` fails on Korean left in the English copy.
- Catalog text for English lives in `src/entities/pattern/i18n/en/`: `patterns/<slug>.json`
  (summary, description, aliases; aliases are searched on Korean pages too),
  `guides/<slug>.json` (detail guidance, loaded with its page), and the generated
  `topics.json` and `keywords.json`. Adding an entry or changing a Korean guide means updating
  the English text too; `catalogText.test.ts` fails on anything missing, extra, empty, still in
  Korean, or out of step with the Korean guide item for item. Read it through
  `localizePattern`, `topicName`, `groupName`, `keywordSummary` and the other helpers in
  `catalogText.ts`.
- Simulations and thumbnails are written in both languages: each entry keeps its stage words in
  `copy.ts` and reads `COPY[useLocale()]`.
- Show a pattern's name with `patternHeadword` / `patternSecondaryName`: Korean pages show the
  Korean name with the English term beside it, English pages the English name once.

## Catalog Conventions

Groups, categories, every collected keyword and the relations between them are generated from
the research tables into `src/entities/pattern/catalog/generated/` (`taxonomy.ts`,
`relations.ts`). Don't edit them by hand. An entry with written content lives in
`src/entities/pattern/catalog/<slug>/` and is picked up automatically:

- `pattern.tsx`: names, summary, description, tags and lazy loaders; `category`, `kind`, `name`
  and `nameKo` must match the keyword row (`catalog.test.ts` checks).
- `guide.ts`: origin, when to use, when not to use, trade-offs, cases (each with a source URL)
  and alternatives (named with the target keyword's Korean name).
- `simulation.ts` with `simulation.test.ts`: the pure, deterministic model, pinned by golden tests.
- `<Name>Demo.tsx`: the controllable simulation. `<Name>Thumbnail.tsx`: the card loop on the
  176x112 `ThumbStage`, driven by `useLoopTime`, replaying the same scenario through the same
  model. Share drawing helpers through a small `stage.ts`; never import the Demo into the
  Thumbnail.
- `copy.ts`: stage words in Korean and English.
- Examples live in `src/snippets/<slug>/`: TypeScript with a Vitest test, Go with `go test`
  (module root `src/snippets/go.mod`), and one config file with a validation test, in that
  order in `sources`. Where possible the TypeScript example is the logic the simulation runs.
- Shared simulation pieces are in `src/shared/sim/` (ticker, loop time, reduced motion, seeded
  RNG, controls, and visual primitives: flow, state machine, chart, outcome strip, lanes). They
  use the default Tailwind palette and stay light, like the demo stage.
- Catalog lists render thumbnails through `ThumbnailFrame` (`src/entities/pattern/ui/`), which
  mounts a thumbnail only while its card is near the viewport. With reduced motion, a thumbnail
  shows its most representative moment.
- Pattern metadata loads its assets lazily via dynamic `import()`. Never statically import a
  guide, demo, thumbnail or `?raw` source into an entry file.

## Commit & Pull Request Guidelines

- Commit titles use a conventional prefix (`feat:`, `fix:`, `docs:`, `test:`, `chore:`) and
  a short imperative summary.
- Keep each commit to one change; content for one entry (simulation, guide, examples) can go
  together.
