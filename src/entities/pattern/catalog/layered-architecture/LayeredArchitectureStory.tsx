import { LayeredArchitectureScene } from "@/entities/pattern/catalog/layered-architecture/LayeredArchitectureScene";
import { STORY } from "@/entities/pattern/catalog/layered-architecture/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: fixed runs over the three layers of the member example. */
export function LayeredArchitectureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LayeredArchitectureScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
