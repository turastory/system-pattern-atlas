import { DeadLetterQueueScene } from "@/entities/pattern/catalog/dead-letter-queue/DeadLetterQueueScene";
import { STORY } from "@/entities/pattern/catalog/dead-letter-queue/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the dead-letter queue model. */
export function DeadLetterQueueStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DeadLetterQueueScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
