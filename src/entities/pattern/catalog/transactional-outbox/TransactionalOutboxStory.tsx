import { OutboxScene } from "@/entities/pattern/catalog/transactional-outbox/OutboxScene";
import { STORY } from "@/entities/pattern/catalog/transactional-outbox/story";
import { useLocale } from "@/shared/i18n/locale";

/**
 * The entry told as a sequence: each chapter is a heading, a small looping animation of one
 * fixed run, and the text. Each chapter ends on the limit that the next one answers, or on the
 * price of its answer.
 */
export function TransactionalOutboxStory() {
  const story = STORY[useLocale()];
  return (
    <ol className="space-y-14">
      {story.chapters.map((chapter, index) => (
        <li key={chapter.title}>
          <h3 className="flex items-baseline gap-3 text-headword font-bold">
            <span className="font-mono text-body-sm font-medium text-subtle">{index + 1}</span>
            {chapter.title}
          </h3>
          <div className="mt-4 rounded-md bg-stage px-3 py-2 sm:px-6">
            <div className="mx-auto max-w-[30rem]">
              <OutboxScene params={chapter.scene} />
            </div>
          </div>
          <div className="mt-4 space-y-3 text-body text-graphite">
            {chapter.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {chapter.note ? (
              <p>
                <span className="mr-2 font-semibold text-ink">
                  {story.noteLabel[chapter.note.kind]}
                </span>
                {chapter.note.text}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
