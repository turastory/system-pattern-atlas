import { CellBasedArchitectureScene } from "@/entities/pattern/catalog/cell-based-architecture/CellBasedArchitectureScene";
import { STORY } from "@/entities/pattern/catalog/cell-based-architecture/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: cells behind an Envoy cell router, recorded, and the router's mapping. */
export function CellBasedArchitectureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CellBasedArchitectureScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
