import { StampedeScene } from "@/entities/pattern/catalog/cache-stampede/StampedeScene";
import { STORY } from "@/entities/pattern/catalog/cache-stampede/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the cache stampede model. */
export function CacheStampedeStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <StampedeScene run={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
