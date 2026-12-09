import { DistributedMonolithScene } from "@/entities/pattern/catalog/distributed-monolith/DistributedMonolithScene";
import { STORY } from "@/entities/pattern/catalog/distributed-monolith/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: lockstep deploys and synchronous calls, then the fixes by cost. */
export function DistributedMonolithStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DistributedMonolithScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
