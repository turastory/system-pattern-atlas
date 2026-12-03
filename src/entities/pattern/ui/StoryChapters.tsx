import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale, type Locale } from "@/shared/i18n/locale";
import { textLinkClassName } from "@/shared/ui/primitives/textLink";

/** What the closing line of a chapter says: the limit that leads on, or the price paid. */
export type StoryNoteKind = "limit" | "cost";

const TEXT: Record<
  Locale,
  {
    readonly note: Record<StoryNoteKind, string>;
    readonly keywords: string;
    readonly entry: string;
  }
> = {
  ko: { note: { limit: "한계", cost: "대가" }, keywords: "주요 키워드", entry: "항목 보기" },
  en: { note: { limit: "Limit", cost: "Cost" }, keywords: "Key terms", entry: "Open entry" },
};

export interface StoryChapterView {
  /** The term the chapter introduces, shown before its title, e.g. "CDC". */
  readonly keyword?: string;
  readonly title: string;
  /** The chapter's looping animation, drawn on the light stage surface. */
  readonly scene: ReactNode;
  /** Paragraphs; `**term**`, `[label](slug)` and `__name__` mark spans (see Marked). */
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export interface StoryKeyword {
  /** The `keyword` of the chapter that introduces it, or the start of a `**term**` in its text. */
  readonly term: string;
  readonly gloss: string;
  /** Catalog entry about the term, when there is one. */
  readonly slug?: string;
}

/**
 * The keyword a `**term**` span names, ignoring case: the longest keyword the span starts with
 * as a whole word, plural included ("Idempotency keys" names "Idempotency key", while "retry"
 * doesn't name "retryThrottling"), or, when the span has a parenthesis,
 * one that starts with the span's words before it ("최소 한 번(at-least-once)" names "최소 한 번
 * 전달", while a bare "deadlock" names "Deadlock" rather than "Deadlock detection").
 */
function keywordOf(span: string, keywords: readonly StoryKeyword[]): StoryKeyword | undefined {
  const text = span.toLowerCase();
  const head = text.includes("(") ? (text.split("(")[0]?.trim() ?? "") : "";
  const matches = keywords.filter((keyword) => {
    const term = keyword.term.toLowerCase();
    const rest = text.slice(term.length);
    const wholeWord = text.startsWith(term) && /^(?:e?s)?(?![\p{L}\p{N}])/u.test(rest);
    return wholeWord || (head.length > 1 && term.startsWith(head));
  });
  return matches.sort((a, b) => b.term.length - a.term.length)[0];
}

/**
 * Text with three kinds of marked spans, each with its own look:
 * - `**term**`: one of this page's key terms, a highlighter stroke. When the term has its own
 *   entry, the stroke also carries the usual text link to it.
 * - `[label](slug)`: a link to another entry, the usual text link.
 * - `__name__`: a name worth noticing that is neither, bold only.
 */
function Marked({
  text,
  keywords,
}: {
  readonly text: string;
  readonly keywords: readonly StoryKeyword[];
}) {
  return text.split(/(\*\*.+?\*\*|__.+?__|\[[^\]]+\]\([a-z0-9-]+\))/).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      const label = part.slice(2, -2);
      const slug = keywordOf(label, keywords)?.slug;
      const entry = slug ? findPatternBySlug(slug) : undefined;
      return (
        <mark key={index} className="highlight font-semibold">
          {entry ? (
            <Link to={patternPath(entry)} className={textLinkClassName}>
              {label}
            </Link>
          ) : (
            label
          )}
        </mark>
      );
    }
    if (part.startsWith("__") && part.endsWith("__"))
      return (
        <strong key={index} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    const link = /^\[([^\]]+)\]\(([a-z0-9-]+)\)$/.exec(part);
    const entry = link?.[2] ? findPatternBySlug(link[2]) : undefined;
    if (link && entry)
      return (
        <Link key={index} to={patternPath(entry)} className={textLinkClassName}>
          {link[1]}
        </Link>
      );
    return link ? link[1] : part;
  });
}

const chapterId = (index: number) => `chapter-${index + 1}`;

/** Link to a chapter on this page, through the router so the hash lands in history. */
function ChapterLink({
  index,
  className,
  children,
}: {
  readonly index: number;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const { pathname, search } = useLocation();
  return (
    <Link to={{ pathname, search, hash: `#${chapterId(index)}` }} className={className}>
      {children}
    </Link>
  );
}

/**
 * Index of the chapter that introduces `term`, ignoring case: by its keyword, else by a marked
 * term in its text.
 */
export function chapterOfKeyword(
  chapters: readonly Pick<StoryChapterView, "keyword" | "body" | "note">[],
  term: string,
): number {
  const wanted = term.toLowerCase();
  const byKeyword = chapters.findIndex((chapter) => chapter.keyword?.toLowerCase() === wanted);
  if (byKeyword >= 0) return byKeyword;
  return chapters.findIndex((chapter) =>
    [...chapter.body, chapter.note?.text ?? ""].some((text) =>
      text.toLowerCase().includes(`**${wanted}`),
    ),
  );
}

function KeywordList({
  keywords,
  chapters,
}: {
  readonly keywords: readonly StoryKeyword[];
  readonly chapters: readonly StoryChapterView[];
}) {
  const text = TEXT[useLocale()];
  return (
    <div className="mb-14">
      <h3 className="text-caption font-semibold text-ink">{text.keywords}</h3>
      <dl className="mt-3 divide-y divide-rule border-y border-rule">
        {keywords.map((keyword) => {
          const index = chapterOfKeyword(chapters, keyword.term);
          const entry = keyword.slug ? findPatternBySlug(keyword.slug) : undefined;
          return (
            <div
              key={keyword.term}
              className="grid gap-1 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6"
            >
              <dt className="font-semibold text-ink">
                {index >= 0 ? (
                  <>
                    <span className="mr-2 font-mono text-body-sm font-normal text-subtle">
                      {index + 1}
                    </span>
                    <ChapterLink index={index} className={textLinkClassName}>
                      {keyword.term}
                    </ChapterLink>
                  </>
                ) : (
                  keyword.term
                )}
              </dt>
              <dd className="text-body text-ink">
                {keyword.gloss}
                {entry ? (
                  <>
                    {" "}
                    <Link
                      to={patternPath(entry)}
                      className={`text-body-sm whitespace-nowrap ${textLinkClassName}`}
                    >
                      {text.entry}
                    </Link>
                  </>
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/**
 * An entry told as a sequence: each chapter is a heading (with the term it introduces), a small
 * looping animation with no controls, and the text. A chapter ends on the limit the next one
 * answers, or on the price of its answer. Optional key terms are listed above the chapters.
 */
export function StoryChapters({
  chapters,
  keywords,
}: {
  readonly chapters: readonly StoryChapterView[];
  readonly keywords?: readonly StoryKeyword[];
}) {
  const text = TEXT[useLocale()];
  return (
    <>
      {keywords && keywords.length > 0 ? (
        <KeywordList keywords={keywords} chapters={chapters} />
      ) : null}
      <ol className="space-y-14">
        {chapters.map((chapter, index) => (
          <li
            key={chapter.title}
            id={chapterId(index)}
            data-chapter={chapter.title}
            className="scroll-mt-8"
          >
            <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-headword font-bold text-ink">
              <span className="font-mono text-body-sm font-medium text-subtle">{index + 1}</span>
              {chapter.keyword ? (
                <span>
                  <mark className="highlight">
                    <ChapterLink index={index} className={textLinkClassName}>
                      {chapter.keyword}
                    </ChapterLink>
                  </mark>
                  <span aria-hidden="true" className="ml-3 font-normal text-subtle">
                    -
                  </span>
                </span>
              ) : null}
              <span>{chapter.title}</span>
            </h3>
            <div className="mt-4 rounded-md bg-stage px-3 py-2 sm:px-6">
              <div className="mx-auto max-w-[30rem]">{chapter.scene}</div>
            </div>
            <div className="mt-4 space-y-3 text-body text-ink">
              {chapter.body.map((paragraph) => (
                <p key={paragraph}>
                  <Marked text={paragraph} keywords={keywords ?? []} />
                </p>
              ))}
              {chapter.note ? (
                <p>
                  <span className={`highlight highlight-${chapter.note.kind} mr-2 font-bold`}>
                    {text.note[chapter.note.kind]}
                  </span>
                  <Marked text={chapter.note.text} keywords={keywords ?? []} />
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
