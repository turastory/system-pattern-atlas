import { AbstractFactoryScene } from "@/entities/pattern/catalog/abstract-factory/AbstractFactoryScene";
import { STORY } from "@/entities/pattern/catalog/abstract-factory/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the media lab. */
export function AbstractFactoryStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <AbstractFactoryScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
