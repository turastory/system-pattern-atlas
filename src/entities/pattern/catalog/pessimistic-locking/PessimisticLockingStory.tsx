import { PessimisticLockingScene } from "@/entities/pattern/catalog/pessimistic-locking/PessimisticLockingScene";
import { STORY } from "@/entities/pattern/catalog/pessimistic-locking/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function PessimisticLockingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PessimisticLockingScene runKey={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
