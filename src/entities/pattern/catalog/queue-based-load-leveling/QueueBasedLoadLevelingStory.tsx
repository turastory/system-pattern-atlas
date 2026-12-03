import { LevelingScene } from "@/entities/pattern/catalog/queue-based-load-leveling/LevelingScene";
import { STORY } from "@/entities/pattern/catalog/queue-based-load-leveling/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the load leveling model. */
export function QueueBasedLoadLevelingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LevelingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
