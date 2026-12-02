import { RetryScene } from "@/entities/pattern/catalog/retry/RetryScene";
import { STORY } from "@/entities/pattern/catalog/retry/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the retry model. */
export function RetryStory() {
  const chapters = STORY[useLocale()].map((chapter) => ({
    ...chapter,
    scene: <RetryScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} />;
}
