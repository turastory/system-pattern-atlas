import { ConnectionScene } from "@/entities/pattern/catalog/improper-instantiation/ConnectionScene";
import { STORY } from "@/entities/pattern/catalog/improper-instantiation/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded connection counts or benchmark results. */
export function ImproperInstantiationStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ConnectionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
