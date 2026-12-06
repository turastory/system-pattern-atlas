import { STORY } from "@/entities/pattern/catalog/use-method/story";
import { UseMethodScene } from "@/entities/pattern/catalog/use-method/UseMethodScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying one recorded run of a resource under load. */
export function UseMethodStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <UseMethodScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
