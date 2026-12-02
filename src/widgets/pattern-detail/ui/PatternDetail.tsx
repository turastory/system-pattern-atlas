import {
  createElement,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Link, useLocation, type LinkProps } from "react-router";

import { findPatternBySlug, PATTERNS } from "@/entities/pattern/catalog";
import {
  patternHeadword,
  patternPath,
  type GuideLoader,
  type Pattern,
  type PatternGuide,
  type PatternSource,
  type PreviewLoader,
} from "@/entities/pattern/model/pattern";

import { localizePattern, relationReason } from "@/entities/pattern/i18n/catalogText";
import { relatedKeywords, RELATION_ROLES } from "@/entities/pattern/model/relations";
import { DemoPanel } from "@/widgets/pattern-detail/ui/DemoPanel";
import { usePreviewComponent } from "@/widgets/pattern-detail/ui/PatternPreview";
import {
  AlternativeList,
  CaseList,
  GuidanceList,
  LeadText,
  TradeoffList,
} from "@/widgets/pattern-detail/ui/GuideItems";
import { SourceViewer } from "@/widgets/pattern-detail/ui/SourceViewer";
import { TitleStrip } from "@/widgets/pattern-detail/ui/TitleStrip";
import { useLocale, type Locale } from "@/shared/i18n/locale";
import { useMessages } from "@/shared/i18n/messages";
import { useNearViewport } from "@/shared/lib/useNearViewport";
import { BackToTopButton } from "@/shared/ui/BackToTopButton";
import { Button } from "@/shared/ui/primitives/Button";
import { navLinkClassName, textLinkClassName } from "@/shared/ui/primitives/textLink";

const GUIDE_SECTIONS = [
  { id: "how-it-works", label: "How it works" },
  { id: "when-to-use", label: "When to use" },
  { id: "when-not-to-use", label: "When not to use" },
  { id: "tradeoffs", label: "Trade-offs" },
  { id: "in-practice", label: "In practice" },
  { id: "alternatives", label: "Alternatives" },
  { id: "related", label: "Related" },
  { id: "code", label: "Code" },
] as const;

/** The simulation stage heads the section list. */
const PREVIEW_ID = "preview";
const SECTION_IDS = [PREVIEW_ID, ...GUIDE_SECTIONS.map(({ id }) => id)] as const;

type SectionId = (typeof SECTION_IDS)[number];

function SectionLink({ id, ...props }: Omit<LinkProps, "to" | "id"> & { readonly id: SectionId }) {
  const { pathname, search } = useLocation();
  return <Link to={{ pathname, search, hash: `#${id}` }} {...props} />;
}

function Section({ id, children }: { readonly id: SectionId; readonly children: ReactNode }) {
  const label = GUIDE_SECTIONS.find((section) => section.id === id)?.label;
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-8">
      <h2 id={`${id}-heading`} className="font-serif text-title font-bold">
        <SectionLink id={id} className="group inline-flex items-baseline gap-2">
          {label}
          <span
            aria-hidden="true"
            className={`font-sans text-headword font-medium group-hover:text-ink ${navLinkClassName}`}
          >
            #
          </span>
        </SectionLink>
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function observeSectionPosition(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange);
  window.addEventListener("hashchange", onChange);
  // Lazy-loaded source files can move the sections below them without a scroll.
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onChange) : null;
  observer?.observe(document.body);
  return () => {
    window.removeEventListener("scroll", onChange);
    window.removeEventListener("resize", onChange);
    window.removeEventListener("hashchange", onChange);
    observer?.disconnect();
  };
}

function getCurrentSection(hash: string) {
  const sections = SECTION_IDS.flatMap((id) => {
    const element = document.getElementById(id);
    return element ? [element] : [];
  });
  const first = sections[0];
  if (!first) return null;

  // Match the browser's anchor landing position, allowing for scroll rounding.
  const anchorTop = (parseFloat(getComputedStyle(first).scrollMarginTop) || 0) + 1;
  const remainingScroll =
    document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
  if (window.scrollY > 0 && remainingScroll <= anchorTop) {
    // Near the end, short sections can share a landing position. Fonts and
    // lazy content may also shift the page slightly after the browser jumps.
    const target = sections.find((section) => `#${section.id}` === hash);
    if (target && target.getBoundingClientRect().top >= anchorTop - 2) return target.id;
    if (remainingScroll <= 1) return sections.at(-1)?.id ?? null;
  }
  let current: string | null = null;
  let currentTop = -Infinity;
  for (const section of sections) {
    const top = section.getBoundingClientRect().top;
    if (top > anchorTop) break;
    // In a shared row, prefer the selected anchor or the first section in reading order.
    if (top > currentTop || `#${section.id}` === hash) {
      current = section.id;
      currentTop = top;
    }
  }
  return current;
}

/** The story's chapters (marked `data-chapter` by StoryChapters) and the one being read. */
interface ChapterOutline {
  readonly chapters: readonly { readonly id: string; readonly label: string }[];
  readonly current: string | null;
}

function getChapterOutline(): string {
  const elements = [...document.querySelectorAll<HTMLElement>("#how-it-works [data-chapter]")];
  const anchorTop =
    (elements[0] ? parseFloat(getComputedStyle(elements[0]).scrollMarginTop) : 0) + 1;
  let current: string | null = null;
  for (const element of elements) {
    if (element.getBoundingClientRect().top > anchorTop) break;
    current = element.id;
  }
  const outline: ChapterOutline = {
    chapters: elements.map((element) => ({ id: element.id, label: element.dataset.chapter ?? "" })),
    current,
  };
  // A string snapshot, so the store sees no change while nothing changed.
  return JSON.stringify(outline);
}

/** Chapters under "How it works" in the rail, open while that section is being read. */
function ChapterRail({ outline }: { readonly outline: ChapterOutline }) {
  const { pathname, search } = useLocation();
  return (
    <ol className="mt-2 mb-1 space-y-1.5">
      {outline.chapters.map((chapter, index) => (
        <li key={chapter.id}>
          <Link
            to={{ pathname, search, hash: `#${chapter.id}` }}
            aria-current={outline.current === chapter.id ? "location" : undefined}
            className={`-ml-px flex gap-2 border-l border-transparent py-0.5 pl-7 text-meta leading-snug hover:border-ink aria-[current=location]:border-ink aria-[current=location]:font-semibold aria-[current=location]:text-ink ${navLinkClassName}`}
          >
            <span className="font-mono text-subtle">{index + 1}</span>
            <span>{chapter.label}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/**
 * Up to three written entries close to this one: alternatives and look-alikes from the mapping
 * first, then other entries from the same topic in catalog order.
 */
function similarPatterns(pattern: Pattern, locale: Locale): readonly Pattern[] {
  const linked = relatedKeywords(pattern.slug)
    .filter(({ role }) => role === "alternative" || role === "compare")
    .flatMap(({ keyword }) => PATTERNS.filter((candidate) => candidate.slug === keyword.slug));
  const topic = PATTERNS.filter((candidate) => candidate.category === pattern.category);
  const index = topic.findIndex((candidate) => candidate.slug === pattern.slug);
  const sameTopic = [...topic.slice(index + 1), ...topic.slice(0, Math.max(index, 0))];
  return [...new Set([...linked, ...sameTopic])]
    .filter((candidate) => candidate.slug !== pattern.slug)
    .slice(0, 3)
    .map((candidate) => localizePattern(candidate, locale));
}

/** Links from the mapping, grouped by how they read from this page. */
function RelatedList({ slug }: { readonly slug: string }) {
  const locale = useLocale();
  const messages = useMessages();
  const related = relatedKeywords(slug);
  return (
    <dl className="space-y-6">
      {RELATION_ROLES.map((role) => {
        const items = related.filter((item) => item.role === role);
        if (items.length === 0) return null;
        return (
          <div key={role}>
            <dt className="text-meta text-subtle">{messages.relations[role]}</dt>
            <dd className="mt-2">
              <ul className="border-b border-rule">
                {items.map(({ keyword, relation, reason }) => {
                  const target = findPatternBySlug(keyword.slug);
                  const name = locale === "en" ? keyword.name : keyword.nameKo;
                  return (
                    <li
                      key={keyword.slug}
                      className="grid gap-1 border-t border-rule py-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-8"
                    >
                      <span className="font-semibold">
                        {target ? (
                          <Link to={patternPath(target)} className={textLinkClassName}>
                            {name}
                          </Link>
                        ) : (
                          <>
                            {name}{" "}
                            <span className="text-meta font-normal text-subtle">
                              {messages.detail.planned}
                            </span>
                          </>
                        )}
                      </span>
                      <span className="text-body-sm text-graphite">
                        {relationReason(relation, reason, locale)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

const ICON_CHEVRON =
  "M7.8 4.8a1 1 0 0 1 1.4 0l4.5 4.5a1 1 0 0 1 0 1.4l-4.5 4.5a1 1 0 0 1-1.4-1.4l3.8-3.8-3.8-3.8a1 1 0 0 1 0-1.4Z";

function SectionNavigation({
  similar,
  hasCode,
  hasStory,
}: {
  readonly similar: readonly Pattern[];
  readonly hasCode: boolean;
  readonly hasStory: boolean;
}) {
  const locale = useLocale();
  const messages = useMessages();
  const { hash } = useLocation();
  const current = useSyncExternalStore(observeSectionPosition, () => getCurrentSection(hash));
  const outlineSnapshot = useSyncExternalStore(observeSectionPosition, getChapterOutline);
  const outline = JSON.parse(outlineSnapshot) as ChapterOutline;
  const guideSections = GUIDE_SECTIONS.filter(
    ({ id }) => (id !== "code" || hasCode) && (id !== "how-it-works" || hasStory),
  );
  const sections: readonly { readonly id: SectionId; readonly label: string }[] = hasStory
    ? guideSections
    : [{ id: PREVIEW_ID, label: messages.detail.preview }, ...guideSections];
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-8">
        <nav aria-label={messages.detail.sections}>
          <ul className="space-y-2.5 border-l border-rule">
            {sections.map((section) => (
              <li key={section.id}>
                <SectionLink
                  id={section.id}
                  aria-current={current === section.id ? "location" : undefined}
                  className={`-ml-px block border-l border-transparent pl-4 text-caption hover:border-ink aria-[current=location]:border-ink aria-[current=location]:font-bold aria-[current=location]:text-ink ${navLinkClassName}`}
                >
                  {section.label}
                </SectionLink>
                {section.id === "how-it-works" &&
                current === "how-it-works" &&
                outline.chapters.length > 0 ? (
                  <ChapterRail outline={outline} />
                ) : null}
              </li>
            ))}
          </ul>
        </nav>
        {similar.length > 0 ? (
          <nav aria-label={messages.detail.similar} className="mt-8 border-t border-rule pt-6">
            <p className="text-caption text-graphite">{messages.detail.similar}</p>
            <ul className="mt-2">
              {similar.map((pattern) => (
                <li key={pattern.slug}>
                  <Link
                    to={patternPath(pattern)}
                    className={`group flex min-h-9 items-center justify-between gap-2 text-body-sm ${navLinkClassName}`}
                  >
                    {patternHeadword(pattern, locale)}
                    <svg
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-subtle group-hover:text-ink"
                    >
                      <path d={ICON_CHEVRON} />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </aside>
  );
}

/** The same links as the desktop rail, as one line at the end of the page on narrow screens. */
function SimilarLine({ similar }: { readonly similar: readonly Pattern[] }) {
  const locale = useLocale();
  const messages = useMessages();
  if (similar.length === 0) return null;
  return (
    <nav
      aria-label={messages.detail.similar}
      className="mt-12 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-rule pt-6 lg:hidden"
    >
      <span className="text-caption text-graphite">{messages.detail.similar}</span>
      <ul className="flex flex-wrap items-baseline gap-x-5">
        {similar.map((pattern) => (
          <li key={pattern.slug}>
            <Link
              to={patternPath(pattern)}
              className={`inline-flex min-h-11 items-center text-body-sm font-medium ${textLinkClassName}`}
            >
              {patternHeadword(pattern, locale)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function EntryLine({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-6">
      <dt className="text-meta text-subtle sm:pt-0.5">{term}</dt>
      <dd className="text-graphite">{children}</dd>
    </div>
  );
}

/** Example files, mounted once the section comes near so the highlighter loads on demand. */
function CodeSection({ sources }: { readonly sources: readonly PatternSource[] }) {
  const [ref, near] = useNearViewport<HTMLDivElement>();
  const [seen, setSeen] = useState(near);
  if (near && !seen) setSeen(true);
  return (
    <div ref={ref} className="min-h-40">
      {seen ? <SourceViewer sources={sources} /> : null}
    </div>
  );
}

/** The entry's story chapters, loaded with the page like the simulation stage. */
function StoryView({ load }: { readonly load: PreviewLoader }) {
  const component = usePreviewComponent(undefined, load);
  return (
    <div aria-busy={component === null} className="min-h-40">
      {component ? createElement(component) : null}
    </div>
  );
}

const guides = new Map<GuideLoader, PatternGuide>();

type GuideState =
  | { readonly status: "ready"; readonly guide: PatternGuide }
  | { readonly status: "loading" | "failed"; readonly guide?: never };

/** Loads an entry's guidance once per page; pages seen before render it right away. */
function usePatternGuide(load: GuideLoader): GuideState & { readonly retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<GuideState & { readonly load: GuideLoader }>(() => {
    const guide = guides.get(load);
    return guide ? { load, status: "ready", guide } : { load, status: "loading" };
  });

  useEffect(() => {
    if (guides.has(load)) return;
    let active = true;
    load().then(
      (guide) => {
        guides.set(load, guide);
        if (active) setState({ load, status: "ready", guide });
      },
      () => {
        if (active) setState({ load, status: "failed" });
      },
    );
    return () => {
      active = false;
    };
  }, [load, attempt]);

  const cached = guides.get(load);
  const current: GuideState =
    state.load === load
      ? state
      : cached
        ? { status: "ready", guide: cached }
        : { status: "loading" };
  return {
    ...current,
    retry: () => {
      setState({ load, status: "loading" });
      setAttempt((count) => count + 1);
    },
  };
}

/**
 * Full page for a single pattern: a slim title strip, the simulation stage across the full
 * width, then the guidance as an article with the section rail beside it.
 */
export function PatternDetail({
  pattern,
  breadcrumb,
}: {
  readonly pattern: Pattern;
  /** Trail shown above the headword in the title strip. */
  readonly breadcrumb?: ReactNode;
}) {
  const locale = useLocale();
  const messages = useMessages();
  const { hash } = useLocation();
  const { status, guide, retry } = usePatternGuide(pattern.loadGuide);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const similar = similarPatterns(pattern, locale);
  const sources = pattern.kind === "concept" ? undefined : pattern.sources;
  // The sections arrive after the first render on a fresh visit, so a link to one of them
  // (e.g. #accessibility) lands only once they exist.
  const arrivedLate = useRef(status !== "ready");
  useEffect(() => {
    if (status !== "ready" || !arrivedLate.current) return;
    arrivedLate.current = false;
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [status, hash]);
  return (
    <>
      <header>
        <TitleStrip pattern={pattern} breadcrumb={breadcrumb} headingRef={headingRef} />
      </header>
      {/* The stage takes the full width directly under the title strip. An entry told as a
          story shows that in the article instead. */}
      {pattern.loadStory ? null : (
        <section
          id={PREVIEW_ID}
          aria-label={messages.detail.preview}
          className="scroll-mt-0 border-y border-rule"
        >
          <DemoPanel pattern={pattern} />
        </section>
      )}

      <div className="mx-auto grid max-w-page grid-cols-1 gap-x-16 px-4 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_11rem]">
        <article className="min-w-0 max-w-article">
          <LeadText text={pattern.description} className="text-lead sm:text-intro" />

          {pattern.loadStory ? (
            <div className="mt-14 sm:mt-16">
              <Section id="how-it-works">
                <StoryView load={pattern.loadStory} />
              </Section>
            </div>
          ) : null}

          {guide ? (
            <div className="mt-14 space-y-14 sm:mt-16 sm:space-y-16">
              <div className="grid gap-y-14 md:grid-cols-2 md:gap-x-10">
                <Section id="when-to-use">
                  <GuidanceList items={guide.whenToUse} tone="do" />
                </Section>
                <Section id="when-not-to-use">
                  <GuidanceList items={guide.whenNotToUse} tone="dont" />
                </Section>
              </div>

              <Section id="tradeoffs">
                <TradeoffList items={guide.tradeoffs} />
              </Section>

              <Section id="in-practice">
                <CaseList cases={guide.cases} />
              </Section>

              <Section id="alternatives">
                <AlternativeList alternatives={guide.alternatives} />
              </Section>

              <Section id="related">
                <RelatedList slug={pattern.slug} />
              </Section>

              {sources ? (
                <Section id="code">
                  <CodeSection sources={sources} />
                </Section>
              ) : null}
            </div>
          ) : status === "failed" ? (
            <div
              role="alert"
              className="mt-14 flex flex-wrap items-center gap-3 text-body text-graphite"
            >
              {messages.detail.guideFailed}
              <Button onClick={retry}>{messages.detail.retry}</Button>
            </div>
          ) : (
            <div aria-busy="true" aria-label={messages.detail.guideLoading} />
          )}

          {/* Like the synonym and etymology lines at the foot of a dictionary entry. */}
          {pattern.aliases.length > 0 || guide?.origin ? (
            <dl className="mt-16 divide-y divide-rule border-t border-rule text-body-sm">
              {pattern.aliases.length > 0 ? (
                <EntryLine term={messages.detail.aliases}>{pattern.aliases.join(", ")}</EntryLine>
              ) : null}
              {guide?.origin ? (
                <EntryLine term={messages.detail.origin}>{guide.origin}</EntryLine>
              ) : null}
            </dl>
          ) : null}

          <SimilarLine similar={similar} />
        </article>

        <SectionNavigation
          similar={similar}
          hasCode={sources !== undefined}
          hasStory={pattern.loadStory !== undefined}
        />
      </div>
      <BackToTopButton headingRef={headingRef} />
    </>
  );
}
