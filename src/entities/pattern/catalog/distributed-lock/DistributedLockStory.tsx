import { DistributedLockScene } from "@/entities/pattern/catalog/distributed-lock/DistributedLockScene";
import { STORY } from "@/entities/pattern/catalog/distributed-lock/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function DistributedLockStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DistributedLockScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
