import { HorizontalPodAutoscalerScene } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/HorizontalPodAutoscalerScene";
import { STORY } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a recorded autoscaling run on k3s. */
export function HorizontalPodAutoscalerStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <HorizontalPodAutoscalerScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
