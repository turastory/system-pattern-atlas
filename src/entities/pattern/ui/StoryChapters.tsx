import type { ReactNode } from "react";
import { Link } from "react-router";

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
  /** Paragraphs; `**term**` marks a key term. */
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

/** Text with `**term**` spans drawn as marked key terms. */
function Marked({ text }: { readonly text: string }) {
  return text.split(/\*\*(.+?)\*\*/).map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="font-semibold">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

const chapterId = (index: number) => `chapter-${index + 1}`;

/** Index of the chapter that introduces `term`: by its keyword, else by a marked term in its text. */
export function chapterOfKeyword(
  chapters: readonly Pick<StoryChapterView, "keyword" | "body" | "note">[],
  term: string,
): number {
  const byKeyword = chapters.findIndex((chapter) => chapter.keyword === term);
  if (byKeyword >= 0) return byKeyword;
  return chapters.findIndex((chapter) =>
    [...chapter.body, chapter.note?.text ?? ""].some((text) => text.includes(`**${term}`)),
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
                  <a href={`#${chapterId(index)}`} className={textLinkClassName}>
                    <span className="mr-2 font-mono text-body-sm text-subtle">{index + 1}</span>
                    {keyword.term}
                  </a>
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
          <li key={chapter.title} id={chapterId(index)} className="scroll-mt-8">
            <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-headword font-bold text-ink">
              <span className="font-mono text-body-sm font-medium text-subtle">{index + 1}</span>
              {chapter.keyword ? (
                <span>
                  <mark>{chapter.keyword}</mark>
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
                  <Marked text={paragraph} />
                </p>
              ))}
              {chapter.note ? (
                <p>
                  <span className="mr-2 font-bold">{text.note[chapter.note.kind]}</span>
                  <Marked text={chapter.note.text} />
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
