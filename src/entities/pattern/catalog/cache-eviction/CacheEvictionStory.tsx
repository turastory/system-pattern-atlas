import { CacheEvictionScene } from "@/entities/pattern/catalog/cache-eviction/CacheEvictionScene";
import { STORY } from "@/entities/pattern/catalog/cache-eviction/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function CacheEvictionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CacheEvictionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
