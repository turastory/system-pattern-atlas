import { BackoffScene } from "@/entities/pattern/catalog/exponential-backoff/BackoffScene";
import { STORY } from "@/entities/pattern/catalog/exponential-backoff/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the backoff model. */
export function ExponentialBackoffStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BackoffScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
