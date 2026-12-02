import { OptimisticLockingScene } from "@/entities/pattern/catalog/optimistic-locking/OptimisticLockingScene";
import { STORY } from "@/entities/pattern/catalog/optimistic-locking/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: three recorded runs, then two runs of the contention model. */
export function OptimisticLockingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <OptimisticLockingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
