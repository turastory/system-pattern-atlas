import { MetricTypesScene } from "@/entities/pattern/catalog/metric-types/MetricTypesScene";
import { STORY } from "@/entities/pattern/catalog/metric-types/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a recorded Prometheus run of one metric type. */
export function MetricTypesStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MetricTypesScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
