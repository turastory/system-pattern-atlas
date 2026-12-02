import type { ReactNode } from "react";

import { useLocale, type Locale } from "@/shared/i18n/locale";

/** What the closing line of a chapter says: the limit that leads on, or the price paid. */
export type StoryNoteKind = "limit" | "cost";

const NOTE_LABEL: Record<Locale, Record<StoryNoteKind, string>> = {
  ko: { limit: "한계", cost: "대가" },
  en: { limit: "Limit", cost: "Cost" },
};

export interface StoryChapterView {
  readonly title: string;
  /** The chapter's looping animation, drawn on the light stage surface. */
  readonly scene: ReactNode;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/**
 * An entry told as a sequence: each chapter is a heading, a small looping animation with no
 * controls, and the text. A chapter ends on the limit the next one answers, or on the price of
 * its answer.
 */
export function StoryChapters({ chapters }: { readonly chapters: readonly StoryChapterView[] }) {
  const noteLabel = NOTE_LABEL[useLocale()];
  return (
    <ol className="space-y-14">
      {chapters.map((chapter, index) => (
        <li key={chapter.title}>
          <h3 className="flex items-baseline gap-3 text-headword font-bold">
            <span className="font-mono text-body-sm font-medium text-subtle">{index + 1}</span>
            {chapter.title}
          </h3>
          <div className="mt-4 rounded-md bg-stage px-3 py-2 sm:px-6">
            <div className="mx-auto max-w-[30rem]">{chapter.scene}</div>
          </div>
          <div className="mt-4 space-y-3 text-body text-graphite">
            {chapter.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {chapter.note ? (
              <p>
                <span className="mr-2 font-semibold text-ink">{noteLabel[chapter.note.kind]}</span>
                {chapter.note.text}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
