import { CardinalityScene } from "@/entities/pattern/catalog/cardinality/CardinalityScene";
import { STORY } from "@/entities/pattern/catalog/cardinality/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded Prometheus runs with more and more series. */
export function CardinalityStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CardinalityScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
