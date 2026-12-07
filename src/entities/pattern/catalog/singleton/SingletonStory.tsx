import { SingletonScene } from "@/entities/pattern/catalog/singleton/SingletonScene";
import { STORY } from "@/entities/pattern/catalog/singleton/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the singleton lab. */
export function SingletonStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SingletonScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
