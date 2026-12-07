import { FactoryMethodScene } from "@/entities/pattern/catalog/factory-method/FactoryMethodScene";
import { STORY } from "@/entities/pattern/catalog/factory-method/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the notify lab. */
export function FactoryMethodStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <FactoryMethodScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
