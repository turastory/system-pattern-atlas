import { STORY } from "@/entities/pattern/catalog/retry-without-backoff/story";
import { TightRetryScene } from "@/entities/pattern/catalog/retry-without-backoff/TightRetryScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each sweeping recorded runs of the retry model. */
export function RetryWithoutBackoffStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TightRetryScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
