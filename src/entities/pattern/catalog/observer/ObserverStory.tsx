import { ObserverScene } from "@/entities/pattern/catalog/observer/ObserverScene";
import { STORY } from "@/entities/pattern/catalog/observer/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the shop lab or the Node pitfalls. */
export function ObserverStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ObserverScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
