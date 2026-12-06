import { StaleWhileRevalidateScene } from "@/entities/pattern/catalog/stale-while-revalidate/StaleWhileRevalidateScene";
import { STORY } from "@/entities/pattern/catalog/stale-while-revalidate/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function StaleWhileRevalidateStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <StaleWhileRevalidateScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
