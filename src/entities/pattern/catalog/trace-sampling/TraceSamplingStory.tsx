import { CompareScene } from "@/entities/pattern/catalog/trace-sampling/CompareScene";
import { SamplingScene } from "@/entities/pattern/catalog/trace-sampling/SamplingScene";
import { STORY } from "@/entities/pattern/catalog/trace-sampling/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of each strategy, and a chart of the recorded runs. */
export function TraceSamplingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "compare" ? <CompareScene /> : <SamplingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
