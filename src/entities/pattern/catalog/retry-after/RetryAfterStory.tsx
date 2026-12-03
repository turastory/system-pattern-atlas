import { RetryAfterScene } from "@/entities/pattern/catalog/retry-after/RetryAfterScene";
import { STORY } from "@/entities/pattern/catalog/retry-after/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the Retry-After model. */
export function RetryAfterStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RetryAfterScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
