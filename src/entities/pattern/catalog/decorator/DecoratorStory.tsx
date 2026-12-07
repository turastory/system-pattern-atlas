import { DecoratorScene } from "@/entities/pattern/catalog/decorator/DecoratorScene";
import { STORY } from "@/entities/pattern/catalog/decorator/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the HTTP client lab. */
export function DecoratorStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DecoratorScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
