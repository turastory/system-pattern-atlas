# Contributing

Thanks for helping grow the atlas. Bug reports, new patterns, better guidance and
translation fixes are all welcome.

- **Found a bug or a missing pattern?** Open an issue with the
  [bug report or pattern request form](https://github.com/turastory/system-pattern-atlas/issues/new/choose).
- **Want to add a pattern?** Open a pattern request first, so we can agree on the name, the
  group and the story before you build it.
- **Small fixes** (typos, wording, a broken style) can go straight to a pull request.

Issues and pull requests can be written in English or Korean. Project rules for people and
coding agents are in [`AGENTS.md`](AGENTS.md); the visual rules are in [`DESIGN.md`](DESIGN.md).

## Setup

Install [mise](https://mise.jdx.dev/); it installs the Node.js and pnpm versions pinned in
`mise.toml`. Then:

```sh
mise trust ./mise.toml
mise install
mise run dev
```

Every task installs dependencies from `pnpm-lock.yaml` first. Each task wraps the
`package.json` script of the same name, so `pnpm run <script>` works too.

| Task                       | Purpose                                                                                        |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `mise run dev`             | Start the Vite dev server                                                                      |
| `mise run storybook`       | Start Storybook for site primitives on port 6006                                               |
| `mise run test`            | Run the test suite once (`mise run test:coverage` adds coverage thresholds)                    |
| `mise run format`          | Rewrite files with Prettier                                                                    |
| `mise run lint`            | Run ESLint                                                                                     |
| `mise run typecheck`       | Run `tsc --noEmit`                                                                             |
| `mise run build`           | Typecheck and build into `dist/`                                                               |
| `mise run preview`         | Build, then serve the production build                                                         |
| `mise run storybook:build` | Build the static Storybook into `storybook-static/`                                            |
| `mise run verify`          | Everything CI checks: format, lint, typecheck, coverage, app and Storybook builds (alias `ci`) |

## Project structure

Feature-Sliced Design: `app → pages → widgets → features → entities → shared`. Lower layers
must not import from higher layers.

```text
src/
├─ app/                         # router, layout, global styles and design tokens
├─ pages/                       # catalog, pattern detail, topic index (roadmap), not found
├─ widgets/pattern-detail/      # detail layout, story chapters, guide, source viewer
├─ features/                    # search, copy page/code, theme and language switch
├─ entities/pattern/
│  ├─ model/                    # Pattern, group and category types
│  ├─ catalog/<slug>/           # entry, story, simulation, thumbnail and guide for each entry
│  ├─ catalog/generated/        # keywords, categories and relations (generated, don't edit)
│  ├─ i18n/en/                  # English summaries and guides
│  └─ ui/                       # catalog card, breadcrumb, thumbnail stage and motion
├─ shared/
│  ├─ i18n/                     # site copy in both languages
│  ├─ sim/                      # ticker, loop time, seeded RNG and drawing primitives for scenes
│  └─ ui/                       # tabs and site chrome primitives
└─ snippets/<slug>/             # TypeScript, Go and config examples with their tests
evidence/                       # recorded runs and claim tables that tests read
```

## Adding a pattern

Read one whole entry first: `src/entities/pattern/catalog/circuit-breaker/` for a pattern, or
`write-skew/` for a concept backed by recorded database runs, together with
`src/snippets/<same slug>/` and its English files. The Korean text is the source; English
follows it item for item.

1. **Pick the keyword.** Every entry has a row in the generated keyword list
   (`catalog/generated/taxonomy.ts`) that fixes its slug, names, group, category and kind
   (`pattern`, `concept`, `failure`, `law`, `practice` or `antipattern`). The list is generated
   from the maintainer's research tables, so a new keyword starts as a pattern request.
2. **Write the model** in `catalog/<slug>/simulation.ts` with `simulation.test.ts`: a pure,
   deterministic model (seeded RNG, no timers) pinned by golden tests. Scenes and the thumbnail
   replay this model; they never invent their own numbers.
3. **Write the story** in `story.ts` (`{ keywords, chapters }` for each locale),
   `<Name>Story.tsx` and `<Name>Scene.tsx`, with `story.test.ts`. The kind decides the order of
   the chapters:
   - a pattern starts from the simplest approach and shows what each step fixes;
   - a failure mode goes from how it starts, to how it grows, to fixes by cost;
   - a concept goes from a simple model, to where it breaks, to each refinement;
   - a law shows the relation with numbers from the model, then where it misleads.

   Put scene words in `copy.ts` in both languages and share drawing helpers through a small
   `stage.ts`. Label model results as results of this simulation, not as measurements.

4. **Add `<Name>Thumbnail.tsx`**: the card loop on the 176x112 `ThumbStage`, driven by
   `useLoopTime` and replaying one scenario through the same model. Under reduced motion it
   shows its most representative moment.
5. **Write `guide.ts`**: `origin` (optional), `whenToUse`, `whenNotToUse`, `cases` and
   `alternatives`. Every case needs a source URL to a page that says what the case claims;
   prefer primary sources (official docs, papers, engineering blogs, source code). An
   alternative names another entry by its Korean name and links its slug only when that
   entry exists.
6. **Add the examples** in `src/snippets/<slug>/`: TypeScript with a Vitest test, Go with
   `go test` (module root `src/snippets/go.mod`), and one config or SQL file checked by the
   real tool, in that order in `sources`. Where possible the TypeScript example is the logic
   the simulation runs. Go tests must not depend on timing.
7. **Record what you claim.** Claims that come from a run (database behaviour, tool output,
   benchmark numbers) need the run itself under `evidence/`, and the tests compare the story
   and guide against it. Say plainly that numbers come from local runs on one machine.
8. **Add the entry file `pattern.tsx`** last. `category`, `kind`, `name` and `nameKo` must
   match the keyword row. Everything else loads lazily with dynamic `import()`
   (`loadGuide`, `loadStory`, `loadThumbnail`, and `load` in each `sources` item); never import
   a guide, story, thumbnail or `?raw` file statically. The catalog picks the folder up
   automatically.
9. **Add the English text**: the summary, description and aliases in
   `src/entities/pattern/i18n/en/patterns/<slug>.json`, and the guide in
   `src/entities/pattern/i18n/en/guides/<slug>.json`, item for item with `guide.ts`.
10. **Check it**: run `mise run verify` and
    `cd src/snippets && gofmt -l . && go vet ./... && go test ./...`. Open the Korean and
    English detail pages at desktop and mobile widths, and the card on `/`, and look for text
    that overlaps or runs outside a scene.

Several tests guard these rules, so a failing check usually points at the step that was
missed. `catalog.test.ts` checks that every entry matches its keyword row, has the three
example kinds and sourced cases in both languages; `catalogText.test.ts` fails when English
text is missing, still Korean, or out of step with the Korean guide. Fix the entry rather
than loosening the check.

## Changing site text

Text outside the patterns (menus, buttons, headings, empty states) lives in
`src/shared/i18n/messages.ts`. Add or change a key in both Korean and English. When you change
a pattern's Korean summary, description or guide, update its English text as well.

## Pull requests and CI

1. Fork the repository and create a topic branch from `main` (e.g., `feat/<slug>`,
   `fix/<topic>`, `docs/<topic>`).
2. Follow [`DESIGN.md`](DESIGN.md) when touching site chrome: use token names, not raw values.
   `src/app/styles/designTokens.test.ts` rejects raw hex colours, default Tailwind palette
   colours, and arbitrary font sizes or radii in site chrome files.
3. Write commit messages following Conventional Commits (`feat:`, `fix:`, `docs:`,
   `refactor:`, etc.).
4. Run `mise run verify` before opening the pull request, and fill in the pull request
   template.
5. [`ci.yml`](.github/workflows/ci.yml) runs `mise run verify` on every pull request against
   `main`. A maintainer reviews and merges it.

## Deployment

Merged changes deploy automatically: [`deploy-cloudflare.yml`](.github/workflows/deploy-cloudflare.yml)
publishes `main` to <https://system-pattern-atlas.turastory.com/>, so a pull request needs no deploy
step. To check a production build locally, run `mise run preview`.
