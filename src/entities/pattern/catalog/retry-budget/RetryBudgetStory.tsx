import { RetryBudgetScene } from "@/entities/pattern/catalog/retry-budget/RetryBudgetScene";
import { STORY } from "@/entities/pattern/catalog/retry-budget/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the retry budget model. */
export function RetryBudgetStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RetryBudgetScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
