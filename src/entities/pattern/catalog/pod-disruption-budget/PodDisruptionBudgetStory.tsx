import { PodDisruptionBudgetScene } from "@/entities/pattern/catalog/pod-disruption-budget/PodDisruptionBudgetScene";
import { STORY } from "@/entities/pattern/catalog/pod-disruption-budget/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded node drains and disruptions on k3s. */
export function PodDisruptionBudgetStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PodDisruptionBudgetScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
