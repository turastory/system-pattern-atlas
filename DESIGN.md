# Design System

System Pattern Atlas is a dictionary of development and infrastructure patterns, built on the
UI Pattern Atlas design. The site reads like a typeset reference: ink on white paper, serif
headwords, rules instead of boxes. The simulation stage is the only coloured part, and inside it
strong colour means state. The 2026-12-01 redesign (`design/DECISION.md`) takes the stage and the
catalog structure from concept B and the article body and diagram roles from concept A.

Tokens live in [`src/app/styles/global.css`](src/app/styles/global.css) (`@theme`). Use the
token names below in class names, never raw values. `src/app/styles/designTokens.test.ts`
fails on raw hex colours, default palette colours, default type steps, arbitrary font sizes or
radii in site chrome, on state or role colours outside the stage frame, and on any token in
`global.css` that this file does not document.

**Scope.** Chrome tokens are for the site chrome. Components in `src/shared/ui/patterns/` and the
catalog demos and thumbnails use the default Tailwind palette so they can be copied into any
project; they may also use the stage tokens below.

## Hierarchy

Not every element gets equal weight. Each page has three levels, set by size, weight, colour,
font and interaction, in that order of preference.

| Page    | Level 1                                                  | Level 2                                                        | Level 3                                                     |
| ------- | -------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------- |
| Detail  | Headword (`display`, serif 700) and the stage            | Lead sentences (`body` ink), section headings (`title` serif)  | Detail sentences (`body-sm` graphite), meta (`meta` subtle) |
| Catalog | Group heading (`display-sm` serif over a 2px `ink` rule) | Written entries: thumbnail and headword (`headword` serif 700) | Summaries, topic sub-headings, planned entries, counts      |

- Lead and detail (D-023): every guidance item (when to use, when not to use, trade-offs,
  alternatives, case scenarios) renders its first sentence as level 1 and the rest as level 2.
  The split happens at render time (`splitLead`), so content files stay plain strings.
- Disclosure: trade-offs show only the lead; the detail opens on click.
- No helper sentences, stripe banners or card-wrapped sections. A count, an icon or a tooltip
  replaces a sentence that explains the screen.

## Colour

Light and dark themes. The site follows the operating system until the visitor presses the
sun/moon toggle in the header; the choice is stored per browser and applied to `<html data-theme>` before first
paint (inline script in `index.html`). Only colour values change between themes, never class
names. Use the `dark:` variant only when a role genuinely needs a different utility.

| Token             | Light                   | Dark                     | Role                                                |
| ----------------- | ----------------------- | ------------------------ | --------------------------------------------------- |
| `paper`           | `#ffffff`               | `#141517`                | Page background, text on `ink`                      |
| `ink`             | `#1d1f23`               | `#e8e9eb`                | Primary text, primary button, focus outline         |
| `graphite`        | `#5f6670`               | `#a2a8b1`                | Secondary text, meta, inactive navigation (≥ 5.9:1) |
| `subtle`          | `#8b919a`               | `#6f757e`                | Placeholders and disabled text only                 |
| `rule`            | `#e3e5e8`               | `#2a2d31`                | Dividers and section rules                          |
| `rule-strong`     | `#c4c9d0`               | `#43474e`                | Input borders, resting link underline               |
| `field`           | `#f1f2f4`               | `#1d1f22`                | Thumbnail placeholder, hover surface                |
| `field-hover`     | `#e8eaed`               | `#25282c`                | `field` under the pointer                           |
| `marker`          | `#ffe45c`               | same                     | Highlighter: search matches                         |
| `marker-ink`      | `#1d1f23`               | same                     | Text on `marker`                                    |
| `highlight`       | `rgb(255 228 92 / .42)` | `rgb(255 228 92 / .22)`  | Highlighter stroke under key terms in story text    |
| `highlight-limit` | `rgb(239 68 68 / .24)`  | `rgb(248 113 113 / .26)` | Stroke under a chapter's limit label                |
| `highlight-cost`  | `rgb(59 130 246 / .22)` | `rgb(96 165 250 / .26)`  | Stroke under a chapter's cost label                 |
| `positive`        | `#047857`               | `#34d399`                | "When to use" marks                                 |
| `negative`        | `#be123c`               | `#fb7185`                | "When not to use" marks                             |
| `canvas`          | `#f1f2f4`               | `#dfe2e6`                | Legacy demo stage (being replaced by `stage`)       |
| `canvas-raised`   | `#ffffff`               | `#f5f6f7`                | Hover on `canvas`                                   |
| `canvas-ink`      | `#1d1f23`               | same                     | Text on `canvas`                                    |
| `canvas-muted`    | `#5f6670`               | same                     | Secondary text on `canvas`                          |
| `scrim`           | `rgb(0 0 0 / .45)`      | same                     | Backdrop behind modal UI (search palette)           |
| `code-bg`         | `#1e1e1e`               | same                     | Code block surface (VS Code Dark+)                  |
| `code-fg`         | `#d4d4d4`               | same                     | Plain code and code toolbar text                    |
| `code-muted`      | `#8b8b8b`               | same                     | Secondary code toolbar text                         |
| `code-rule`       | `rgb(255 255 255 / .1)` | same                     | Dividers and borders on `code-bg`                   |

Green and red appear in chrome only as the plus and minus marks of "when to use" and "when not
to use". Syntax colours come from the shiki Dark+ theme and are not tokens. The copy-paste
components and thumbnails are light-only samples; they keep their own palette in both themes.

## Stage colours

The simulation stage and the thumbnails share these tokens. They stay light in both themes:
only `stage` itself dims a little in dark mode so the plate does not glare. Use them as
`bg-stage`, `fill-role-client`, `stroke-state-fail`, `text-state-block-ink` and so on.

| Token         | Light     | Dark      | Role                                           |
| ------------- | --------- | --------- | ---------------------------------------------- |
| `stage`       | `#f7f7f5` | `#ecedea` | Stage ground                                   |
| `stage-node`  | `#ffffff` | same      | Neutral node fill                              |
| `stage-ink`   | `#1d1f23` | same      | Node outlines, labels, active wires and badges |
| `stage-muted` | `#6b7079` | same      | Secondary labels on the stage                  |
| `stage-faint` | `#a3a8b0` | same      | Idle step labels, parameter keys, healthy bars |
| `stage-wire`  | `#b4b8bf` | same      | Idle wires and badge outlines                  |
| `stage-grid`  | `#d9dad6` | same      | Slider tracks, dividers on the stage           |

**State colours.** Strong colour means state, never component type. Healthy traffic stays ink
or grey. Each state has a strong colour (wires, badges, big numbers), a `-soft` fill for the
node in that state and an `-ink` variant for text on light ground.

| Token              | Value     | State                                                  |
| ------------------ | --------- | ------------------------------------------------------ |
| `state-fail`       | `#e5484d` | Failed responses, failing service, rate over threshold |
| `state-fail-soft`  | `#feebec` |                                                        |
| `state-fail-ink`   | `#b4232a` |                                                        |
| `state-block`      | `#e79c13` | OPEN, rejected calls, amplified hops, queue growth     |
| `state-block-soft` | `#ffefcf` |                                                        |
| `state-block-ink`  | `#9a5b00` |                                                        |
| `state-probe`      | `#3e63dd` | HALF_OPEN and its trial calls                          |
| `state-probe-soft` | `#e8eeff` |                                                        |
| `state-probe-ink`  | `#2c4bb5` |                                                        |

**Role pastels.** One very light fill per component role, kept across every diagram and
thumbnail, so roles read at thumbnail size (ByteByteGo style). A node in a state swaps its role
fill for the state's `-soft` fill and outline, so state always wins.

| Token          | Value     | Role                                        |
| -------------- | --------- | ------------------------------------------- |
| `role-client`  | `#edf3fc` | Clients, callers, user groups               |
| `role-gate`    | `#f7f0e6` | Breakers, proxies, limiters, gateways       |
| `role-service` | `#eaf6ee` | Services                                    |
| `role-store`   | `#f2eefb` | Databases and other durable stores          |
| `role-queue`   | `#eefaf8` | Queues, brokers, topics, logs               |
| `role-cache`   | `#fdfbe8` | Caches                                      |
| `role-worker`  | `#f3f4f6` | Workers, relays, consumers, background jobs |

## Typography

| Family  | Font                     | Use                                                       |
| ------- | ------------------------ | --------------------------------------------------------- |
| `sans`  | Pretendard Variable      | Everything except headwords and code                      |
| `serif` | Noto Serif KR (600, 700) | Headwords: page titles, group and section headings, names |
| `mono`  | System monospace         | Code, parameter names, tags in meta lines                 |

Both web fonts are self-hosted from npm and split by `unicode-range`. Korean text wraps
between words (`word-break: keep-all`).

| Token             | Size / line height | Use                                                     |
| ----------------- | ------------------ | ------------------------------------------------------- |
| `text-display-lg` | 48 / 1.1           | Reserved for a visible catalog title                    |
| `text-display`    | 36 / 1.2           | Detail headword from `sm`, roadmap and not-found titles |
| `text-display-sm` | 28 / 1.25          | Detail headword on phones, catalog group headings       |
| `text-title`      | 24 / 1.3           | Section headings in the detail article                  |
| `text-headword`   | 19 / 1.4           | Entry names in catalog rows                             |
| `text-intro`      | 19 / 1.7           | First paragraph of the detail article from `sm`         |
| `text-lead`       | 17 / 1.75          | Summary line, case names, search input, intro on phones |
| `text-body`       | 16 / 1.75          | Level 1 of guidance items                               |
| `text-body-sm`    | 15 / 1.65          | Level 2 detail, summaries in catalog rows               |
| `text-caption`    | 14 / 1.5           | Buttons, navigation, breadcrumbs                        |
| `text-meta`       | 13 / 1.45          | Meta lines, source links, English names in rows         |
| `text-micro`      | 12 / 1.4           | Counts and keyboard hints                               |
| `text-code`       | 13 / 1.85          | Code blocks                                             |

Weights: 400 body, 500 emphasis and trade-off leads, 600 sub-headings, 700 headwords and
titles. The detail article is at most `max-w-article` (46rem, about 55 Korean characters).

## Spacing and layout

- Tailwind's 4px spacing scale, nothing off-scale.
- Containers: `max-w-wide` (90rem) for the header, the detail title strip and the catalog;
  `max-w-page` (72rem) for the detail article with its section rail; `max-w-article` (46rem)
  for the article text; `max-w-search` (42rem) for the search palette. Gutters `px-4` / `sm:px-6`.
- Detail page: title strip, then the stage across the full width between two `rule` lines,
  then the article. Sections sit `space-y-16` apart, headings `mt-4` above their content.
- The stage keeps `min-h-preview` (44rem) only while its demo loads, so the page doesn't jump.
- Catalog: group navigation in a 12rem left column from `lg`, search and results to its right.

## Shape and depth

| Token             | Value | Use                                 |
| ----------------- | ----- | ----------------------------------- |
| `rounded-tag`     | 3px   | Highlighter marks, keyboard hints   |
| `rounded-control` | 6px   | Buttons                             |
| `rounded-input`   | 10px  | Search input                        |
| `rounded-thumb`   | 10px  | Thumbnail frame in catalog rows     |
| `rounded-surface` | 12px  | Code blocks, menus                  |
| `shadow-overlay`  | soft  | Floating UI only (menus, skip link) |

No shadows, borders or backgrounds around entries or sections. Rules separate rows; a 2px `ink`
rule marks a catalog group.

## Components

Shared chrome primitives live in `src/shared/ui/primitives/`.

- **Button** (`Button`, `buttonClassName`): `primary` is ink with paper text for the one main
  action on a screen; `quiet` is graphite text with a `field` hover for toolbar actions;
  `quietOnCanvas` is the same on the demo `canvas`; `icon` is a square icon-only button (always
  give it an `aria-label`). Router links that act as buttons use
  `buttonClassName`.
- **Links** (`textLinkClassName`): ink text, `rule-strong` underline that turns ink on hover.
  **Navigation links** (`navLinkClassName`): graphite, ink on hover, no underline.
- **Catalog navigation**: the groups (All first) as one list with their entry counts in
  `micro`. From `lg` it is a plain text column on the left; the selected group gets a 2px `ink`
  bar on its left edge and semibold text, nothing else. Below `lg` the same list is a sticky,
  horizontally scrolling row under the header with an `ink` underline on the selected group.
  "All topics" closes the column. Detail breadcrumbs link to the group and the topic (small
  screens drop the first step; the current page is for screen readers only, since the headword
  follows); a separate return link restores the catalog query and filters.
- **Catalog groups**: a serif `display-sm` group heading over a 2px `ink` rule with the count at
  the right; each topic below it is a sub-heading (`body-sm` semibold, description in `meta`,
  count in `micro`).
- **Search input**: `rounded-input`, `rule-strong` border, ink border and ring on focus, then
  one `meta` line with the item and simulation counts.
- **Catalog row** (`PatternCard`): no card. The looping thumbnail in its `rounded-thumb` frame
  on the left (220x140 from `sm`, 132x84 on phones), then the serif headword with the English
  term in `meta` `graphite`, the one-line summary in `body-sm` `graphite` and a `meta` line: an
  `ink` dot with "simulation", the example service and up to two tags in `mono`. Rows are two
  to a line from `xl`, separated by `rule` hairlines; hover underlines the headword.
- **Planned entries**: text only, three to a line, under one `micro` "planned" label: the name
  in `body-sm` `graphite`, the English term and description in `meta` `subtle`.
- **Detail title strip**: breadcrumb, then the headword (`display`, serif 700) with the English
  term (`lead` `graphite`) and, after a `rule-strong` divider, the one-line summary in `lead`
  `graphite`. From `lg`, jump links (when to use, in practice, code) and copy page sit at the
  right.
- **Stage**: full width directly under the title strip, between two `rule` lines. The stage
  internals are documented with the simulation primitives in `src/shared/sim/`.
- **Detail article**: the description as an intro (lead sentence in ink, the rest in
  `graphite`), then the sections. When to use and when not to use sit side by side from `md`,
  each item a row with a `positive` plus or `negative` minus mark. Trade-offs are a numbered
  list (serif numerals in `subtle`); each row is a button with `aria-expanded` that shows the
  detail under it. Cases and alternatives are two-column ledgers (name in 11rem, text beside
  it) that stack on phones; each case ends with its source link and an external-link icon.
  Aliases and the name origin close the article as quiet `dt`/`dd` lines. The section rail on
  the right starts with the simulation and ends with code; "similar patterns" (alternatives
  and look-alikes from the mapping first, then the same topic; up to three) sit under it, and
  on narrow screens close the page as one line.
- **Copy page**: split button under the summary on phones and at the right of the title strip
  on wider screens (`rule-strong` border, `rounded-control`, graphite text with a `field`
  hover). The main half copies the page as
  Markdown for LLMs; the chevron opens a menu (`rounded-surface`, `shadow-overlay`) with the same
  copy action and a plain-text Markdown view. Arrow keys move, Escape closes.
- **Code block**: the last article section. `code-bg` surface with Dark+ syntax colours, file
  tabs above (TypeScript, Go, config in that order). It mounts when the section comes near the
  viewport, so the highlighter loads on demand.
- **Storybook** (`mise run storybook`) shows the site primitives with a light/dark toolbar and
  every copy-paste pattern component.
- **Theme toggle**: one `icon` button in the header. The icon shows the current theme (sun or
  moon); the label says what pressing it does.
- **Small-screen header**: the logo, the compact language button (KO or EN) and the site menu.
  A pattern page adds a back button for the previous results or parent topic and shortens the
  site name to "Atlas". Pages outside the catalog include the search palette button.
  On phones, scrolling down hides the header and the group row together.
  Scrolling up brings them back, with the catalog controls directly below the header.
  The site menu contains the full topic index, GitHub and the theme switch.
- **Language menu**: the last item in the desktop header, after a thin `rule` divider: the
  current language name and a chevron as a `quiet` button. It opens a small list (`rounded-surface`,
  `shadow-overlay`) linking the same page in each language, each name written in its own
  language.
- **Search**: the catalog opens with the search box on top of the results and no visible
  title (the `h1` is screen-reader only). The box scrolls with the page. Below `lg`, once it
  scrolls out of view, a search button in the sticky group row returns to the box and focuses
  it, keeping the query and group. Back to top returns to the heading. On every page, ⌘K / Ctrl+K opens the search palette
  at the current scroll position. Outside the catalog, the header also has a button for the palette.
- **Focus**: 2px `ink` outline with 2px offset on every focusable element.

## Imagery and icons

- Inline 20×20 solid SVG icons in `currentColor`, `aria-hidden`, next to a text label.
- No photos or illustrations. Each pattern is shown by its own looping thumbnail, which
  replays the same use case as its detail page demo (see `AGENTS.md`).
- Motion: only the thumbnails loop; they stop on their representative frame under
  `prefers-reduced-motion`.
  Product decision: the loops play continuously with no on-page pause control. This leaves
  WCAG 2.2.2 (Pause, Stop, Hide) unmet for the card previews; reduced motion is the only
  way to stop them. Revisit before claiming WCAG conformance.
