import { DeadlineScene } from "@/entities/pattern/catalog/deadline-propagation/DeadlineScene";
import { STORY } from "@/entities/pattern/catalog/deadline-propagation/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the deadline propagation model. */
export function DeadlinePropagationStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DeadlineScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
