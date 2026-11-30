import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigationType, useSearchParams } from "react-router";

import {
  CATALOG_SECTIONS,
  CATALOG_TABS,
  resolveCatalogCategory,
  ROADMAP_TOPICS,
  catalogSectionFor,
  type RoadmapEntry,
  type RoadmapTopic,
} from "@/entities/pattern/catalog/roadmap";
import {
  groupName,
  localizedPatterns,
  roadmapEntryText,
  topicDescription,
  topicName,
} from "@/entities/pattern/i18n/catalogText";
import { PATTERNS } from "@/entities/pattern/catalog";
import {
  roadmapEntryDestination,
  roadmapEntryHref,
  type RoadmapEntryStatus,
} from "@/entities/pattern/catalog/roadmapLinks";
import type { Pattern } from "@/entities/pattern/model/pattern";
import { PatternCard } from "@/entities/pattern/ui/PatternCard";
import { searchPatterns } from "@/features/search-patterns/model/searchPatterns";
import { roadmapMatcher } from "@/features/search-patterns/model/searchRoadmap";
import { CategoryFilter } from "@/features/search-patterns/ui/CategoryFilter";
import { SearchField, SearchJumpButton } from "@/features/search-patterns/ui/SearchField";
import { useLocale } from "@/shared/i18n/locale";
import { useMessages } from "@/shared/i18n/messages";
import { Highlight } from "@/shared/ui/Highlight";
import { Button } from "@/shared/ui/primitives/Button";
import { navLinkClassName } from "@/shared/ui/primitives/textLink";

import { BackToTopButton } from "@/shared/ui/BackToTopButton";

import { topicHeadingId, topicSectionId } from "@/pages/catalog/ui/TopicNavigation";

const QUERY_PARAM = "q";
const CATEGORY_PARAM = "category";

interface CatalogReference {
  readonly topic: RoadmapTopic;
  readonly entry: RoadmapEntry;
  readonly href: string;
  readonly status: RoadmapEntryStatus;
  readonly hasDemo: boolean;
}

const TOPICS = ROADMAP_TOPICS.map((topic) => ({
  ...topic,
  section: catalogSectionFor(topic),
  references: topic.entries.flatMap((entry) => {
    const { href, status, hasDemo } = roadmapEntryDestination(topic, entry);
    if (hasDemo) return [];
    return [{ topic, entry, href: href ?? roadmapEntryHref(topic, entry), status, hasDemo }];
  }),
}));

/** Entries under each category tab while browsing: demos plus roadmap and comparison entries. */
const TAB_COUNTS: Readonly<Record<string, number>> = Object.fromEntries(
  CATALOG_TABS.map(({ id }) => [
    id,
    TOPICS.filter((topic) => id === "all" || topic.section?.id === id).reduce(
      (sum, topic) =>
        sum +
        PATTERNS.filter((pattern) => pattern.category === topic.id).length +
        topic.references.length,
      0,
    ),
  ]),
);

interface PatternRowsProps {
  readonly label: string;
  readonly patterns: readonly Pattern[];
  readonly query: string;
  readonly returnSearch: string;
  readonly headingLevel: 3 | 4;
}

/** Written entries as thumbnail rows, two to a line on wide screens, split by hairlines. */
function PatternRows({ label, patterns, query, returnSearch, headingLevel }: PatternRowsProps) {
  return (
    <ul aria-label={label} className="grid gap-x-10 xl:grid-cols-2">
      {patterns.map((pattern, index) => (
        <li
          key={pattern.slug}
          className={`border-t ${index === 0 ? "border-transparent" : "border-rule"} ${index === 1 ? "xl:border-transparent" : ""}`}
        >
          <PatternCard
            pattern={pattern}
            query={query}
            returnSearch={returnSearch}
            headingLevel={headingLevel}
          />
        </li>
      ))}
    </ul>
  );
}

/** Entries without a page yet: names and a line of description, quiet and text only. */
function ReferenceList({
  references,
  query,
  returnSearch,
  headingLevel,
}: {
  readonly references: readonly CatalogReference[];
  readonly returnSearch: string;
  readonly query: string;
  readonly headingLevel: 3 | 4;
}) {
  const Heading = headingLevel === 4 ? "h4" : "h3";
  const locale = useLocale();
  const messages = useMessages();
  return (
    <div>
      <p aria-hidden="true" className="text-micro text-subtle">
        {messages.entryStatus.planned}
      </p>
      <ul
        aria-label={messages.catalog.references}
        className="mt-1 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3"
      >
        {references.map(({ topic, entry, href }) => {
          const text = roadmapEntryText(topic, entry, locale);
          return (
            <li key={href}>
              <Link to={href} state={{ returnSearch }} className="group block py-2">
                <Heading className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-body-sm font-medium text-graphite underline-offset-4 group-hover:text-ink group-hover:underline">
                    <Highlight text={text.title} query={query} />
                  </span>
                  {text.secondaryName ? (
                    <>
                      {" "}
                      <span className="text-meta text-subtle">
                        <Highlight text={text.secondaryName} query={query} />
                      </span>
                    </>
                  ) : null}
                </Heading>
                <p className="text-meta text-subtle">
                  <Highlight text={text.description} query={query} />
                </p>
                <span className="sr-only">{messages.entryStatus.planned}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface TopicGroup {
  readonly topic: (typeof TOPICS)[number];
  readonly patterns: readonly Pattern[];
  readonly references: readonly CatalogReference[];
  readonly count: number;
}

/** Topics of one group under a sub-heading: written entries first, planned ones after. */
function TopicSection({
  group: { topic, patterns, references, count },
  returnSearch,
}: {
  readonly group: TopicGroup;
  readonly returnSearch: string;
}) {
  const locale = useLocale();
  const messages = useMessages();
  return (
    <section
      id={topicSectionId(topic.id)}
      aria-labelledby={topicHeadingId(topic.id)}
      className="scroll-mt-4 pt-6 max-lg:scroll-mt-[calc(var(--catalog-navigation-height)+1rem)]"
    >
      <div className="flex items-baseline gap-3">
        <h3 id={topicHeadingId(topic.id)} tabIndex={-1} className="text-body-sm font-semibold">
          {topicName(topic, locale)}
        </h3>
        <p className="min-w-0 truncate text-meta text-graphite max-sm:hidden">
          {topicDescription(topic, locale)}
        </p>
        <span className="ml-auto shrink-0 text-micro text-subtle tabular-nums">
          {messages.catalog.topicCount(count)}
        </span>
      </div>
      <div className="mt-1 space-y-4">
        {patterns.length > 0 ? (
          <PatternRows
            label={messages.catalog.topicDemos(topicName(topic, locale))}
            patterns={patterns}
            query=""
            returnSearch={returnSearch}
            headingLevel={4}
          />
        ) : null}
        {references.length > 0 ? (
          <div className={patterns.length > 0 ? "border-t border-rule pt-3" : "pt-2"}>
            <ReferenceList
              references={references}
              query=""
              returnSearch={returnSearch}
              headingLevel={4}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function CatalogPage() {
  const locale = useLocale();
  const messages = useMessages();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigationType = useNavigationType();
  const urlText = searchParams.get(QUERY_PARAM) ?? "";

  // The router commits URL changes inside a React transition, so a value read back from the
  // URL lags one render behind the input. React then restores the stale value after each input
  // event, which breaks Korean IME composition. The input therefore owns `text`, and the URL
  // follows it. Our own writes are REPLACE navigations; any other navigation (link, back/forward)
  // is an outside change and resets the text from the URL.
  const [text, setText] = useState(urlText);
  const [syncedLocationKey, setSyncedLocationKey] = useState(location.key);
  if (location.key !== syncedLocationKey) {
    setSyncedLocationKey(location.key);
    if (navigationType !== "REPLACE") setText(urlText);
  }
  const {
    category,
    section: selectedSection,
    activeTab,
  } = resolveCatalogCategory(searchParams.get(CATEGORY_PARAM));
  const isBrowsing = !text.trim();
  // Keep sibling topics available when narrowing a search to one topic.
  const scope = category === "status" ? category : activeTab;
  const visibleTopics = TOPICS.filter((topic) => {
    if (!isBrowsing && scope !== "status") return scope === "all" || topic.section?.id === scope;
    if (selectedSection) return topic.section?.id === selectedSection.id;
    if (category === "status") return topic.id === "loading" || topic.id === "empty-error";
    return category === "all" || topic.id === category;
  });
  const returnSearch = searchParams.toString() ? `?${searchParams.toString()}` : "";
  const patternMatches = searchPatterns(localizedPatterns(locale), { text, category: "all" });
  const matchesReference = roadmapMatcher(text);
  const groups = visibleTopics.map((topic) => {
    const patterns = patternMatches.filter((pattern) => pattern.category === topic.id);
    const references = topic.references.filter(({ entry }) =>
      matchesReference(
        entry.nameKo,
        entry.name,
        entry.description,
        topic.nameKo,
        entry.group,
        roadmapEntryText(topic, entry, locale).description,
        topicName(topic, locale),
      ),
    );
    return { topic, patterns, references, count: patterns.length + references.length };
  });
  const resultGroups =
    category === scope || isBrowsing ? groups : groups.filter(({ topic }) => topic.id === category);
  const visibleIds = new Set(resultGroups.map(({ topic }) => topic.id));
  const results = patternMatches.filter((pattern) => visibleIds.has(pattern.category));
  const related = resultGroups.flatMap(({ references }) => references);
  const total = results.length + related.length;
  const demoCount = results.length + related.filter(({ hasDemo }) => hasDemo).length;

  function updateParams(next: { text?: string; category?: string }) {
    if (next.text !== undefined) setText(next.text);
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        const nextText = next.text ?? text;
        const nextCategory = next.category ?? category;
        if (nextText) params.set(QUERY_PARAM, nextText);
        else params.delete(QUERY_PARAM);
        if (nextCategory === "all") params.delete(CATEGORY_PARAM);
        else params.set(CATEGORY_PARAM, nextCategory);
        return params;
      },
      { replace: true },
    );
  }

  // The catalog navigation sticks under the header on small screens; sections scroll below it.
  const layoutRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const layout = layoutRef.current;
    if (!nav || !layout) return;
    const measureNavigation = () => {
      layout.style.setProperty("--catalog-navigation-height", `${nav.offsetHeight}px`);
    };
    measureNavigation();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measureNavigation);
    observer.observe(nav, { box: "border-box" });
    return () => observer.disconnect();
  }, []);

  // Browsing lists each group under a ruled heading, its topics as sub-sections.
  const groupSections = CATALOG_SECTIONS.map((section) => {
    const topics = groups.filter(
      ({ topic, count }) => topic.section?.id === section.id && count > 0,
    );
    return { section, topics, count: topics.reduce((sum, group) => sum + group.count, 0) };
  }).filter(({ count }) => count > 0);

  return (
    <div className="mx-auto max-w-wide px-4 pb-24 sm:px-6">
      <title>{`System Pattern Atlas | ${messages.site.name}`}</title>
      {/* The search box is the page's first visible element; the title stays for screen
          readers and search engines. */}
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        {messages.site.name}
      </h1>
      <div
        ref={layoutRef}
        className="lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-x-14 xl:gap-x-16"
      >
        <section className="pt-6 pb-4 sm:pt-8 lg:col-start-2 lg:row-start-1 lg:pb-2">
          <SearchField
            inputRef={searchInputRef}
            value={text}
            onValueChange={(value) => updateParams({ text: value })}
          />
          <p role="status" className="mt-3 text-meta text-graphite tabular-nums">
            {messages.catalog.status(total, demoCount)}
          </p>
          {messages.catalog.demoLanguageNote ? (
            <p className="mt-1 text-meta text-graphite">{messages.catalog.demoLanguageNote}</p>
          ) : null}
        </section>

        <nav
          ref={navRef}
          aria-label={messages.nav.browse}
          className="catalog-navigation sticky top-0 z-10 -mx-4 border-b border-rule bg-paper/95 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:max-h-dvh lg:self-start lg:overflow-y-auto lg:border-b-0 lg:bg-paper lg:px-0 lg:pt-8 lg:pb-8 lg:backdrop-blur-none"
        >
          <div className="flex items-center gap-1">
            <CategoryFilter
              value={activeTab}
              counts={TAB_COUNTS}
              onValueChange={(value) => updateParams({ category: value })}
            />
            <div className="lg:hidden">
              <SearchJumpButton inputRef={searchInputRef} />
            </div>
          </div>
          <Link
            to="/roadmap"
            className={`mt-4 flex min-h-10 items-center justify-between border-t border-rule pt-2 pl-3.5 text-body-sm max-lg:hidden ${navLinkClassName}`}
          >
            {messages.nav.allTopics}
            <span aria-hidden="true">›</span>
          </Link>
        </nav>

        <div className="min-w-0 lg:col-start-2 lg:row-start-2">
          {total === 0 ? (
            <div className="py-20">
              <p className="font-serif text-title font-semibold">
                {text ? messages.search.noMatch(text) : messages.catalog.emptyCategory}
              </p>
              <p className="mt-2 text-graphite">{messages.catalog.tryOtherWords}</p>
              <Button
                variant="primary"
                className="mt-6"
                onClick={() => updateParams({ text: "", category: "all" })}
              >
                {messages.catalog.showAll}
              </Button>
            </div>
          ) : isBrowsing ? (
            groupSections.map(({ section, topics, count }) => (
              <section
                key={section.id}
                aria-labelledby={`group-${section.id}`}
                className="pt-10 first:pt-6 sm:pt-12"
              >
                <div className="flex items-baseline gap-4 border-b-2 border-ink pb-2">
                  <h2 id={`group-${section.id}`} className="font-serif text-display-sm font-bold">
                    {groupName(section.id, locale)}
                  </h2>
                  <span className="ml-auto text-meta text-subtle tabular-nums">
                    {messages.catalog.topicCount(count)}
                  </span>
                </div>
                {topics.map((group) => (
                  <TopicSection key={group.topic.id} group={group} returnSearch={returnSearch} />
                ))}
              </section>
            ))
          ) : (
            <section aria-labelledby="search-results" className="pt-6">
              <h2
                id="search-results"
                className="border-b-2 border-ink pb-2 font-serif text-display-sm font-bold"
              >
                {messages.catalog.searchResults}
              </h2>
              <div className="mt-1 space-y-4">
                {results.length > 0 ? (
                  <PatternRows
                    label={messages.catalog.patternDemos}
                    patterns={results}
                    query={text}
                    returnSearch={returnSearch}
                    headingLevel={3}
                  />
                ) : null}
                {related.length > 0 ? (
                  <div className={results.length > 0 ? "border-t border-rule pt-3" : "pt-3"}>
                    <ReferenceList
                      references={related}
                      query={text}
                      returnSearch={returnSearch}
                      headingLevel={3}
                    />
                  </div>
                ) : null}
              </div>
            </section>
          )}
        </div>
      </div>
      <BackToTopButton headingRef={headingRef} />
    </div>
  );
}
