import { ScalingScene } from "@/entities/pattern/catalog/horizontal-scaling/ScalingScene";
import { STORY } from "@/entities/pattern/catalog/horizontal-scaling/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs of app containers behind nginx. */
export function HorizontalScalingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ScalingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
