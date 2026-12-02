import { RetryStormScene } from "@/entities/pattern/catalog/retry-storm/RetryStormScene";
import { STORY } from "@/entities/pattern/catalog/retry-storm/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the retry storm model. */
export function RetryStormStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RetryStormScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
