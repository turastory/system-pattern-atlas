import { NonRepeatableReadScene } from "@/entities/pattern/catalog/non-repeatable-read/NonRepeatableReadScene";
import { STORY } from "@/entities/pattern/catalog/non-repeatable-read/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function NonRepeatableReadStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <NonRepeatableReadScene runKey={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
