import { IdempotencyKeyScene } from "@/entities/pattern/catalog/idempotency-key/IdempotencyKeyScene";
import { STORY } from "@/entities/pattern/catalog/idempotency-key/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the idempotency key model. */
export function IdempotencyKeyStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <IdempotencyKeyScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
