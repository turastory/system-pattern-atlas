import { PlanScene } from "@/entities/pattern/catalog/query-execution-plan/PlanScene";
import { STORY } from "@/entities/pattern/catalog/query-execution-plan/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded plans. */
export function QueryExecutionPlanStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PlanScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
