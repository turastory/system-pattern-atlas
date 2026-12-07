import { ErrorBudgetScene } from "@/entities/pattern/catalog/error-budget/ErrorBudgetScene";
import { STORY } from "@/entities/pattern/catalog/error-budget/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a view of the recorded run. */
export function ErrorBudgetStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ErrorBudgetScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
