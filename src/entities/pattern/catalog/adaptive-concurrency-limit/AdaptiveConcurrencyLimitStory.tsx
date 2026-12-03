import { ConcurrencyScene } from "@/entities/pattern/catalog/adaptive-concurrency-limit/ConcurrencyScene";
import { STORY } from "@/entities/pattern/catalog/adaptive-concurrency-limit/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the concurrency limit model. */
export function AdaptiveConcurrencyLimitStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ConcurrencyScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
