import { HexagonalArchitectureScene } from "@/entities/pattern/catalog/hexagonal-architecture/HexagonalArchitectureScene";
import { STORY } from "@/entities/pattern/catalog/hexagonal-architecture/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function HexagonalArchitectureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <HexagonalArchitectureScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
