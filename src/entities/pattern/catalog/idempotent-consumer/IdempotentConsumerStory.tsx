import { IdempotentConsumerScene } from "@/entities/pattern/catalog/idempotent-consumer/IdempotentConsumerScene";
import { STORY } from "@/entities/pattern/catalog/idempotent-consumer/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the idempotent consumer model. */
export function IdempotentConsumerStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <IdempotentConsumerScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
