import { OutboxScene } from "@/entities/pattern/catalog/transactional-outbox/OutboxScene";
import { STORY } from "@/entities/pattern/catalog/transactional-outbox/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the outbox model. */
export function TransactionalOutboxStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <OutboxScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
