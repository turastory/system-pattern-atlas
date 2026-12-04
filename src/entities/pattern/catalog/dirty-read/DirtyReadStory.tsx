import { DirtyReadScene } from "@/entities/pattern/catalog/dirty-read/DirtyReadScene";
import { STORY } from "@/entities/pattern/catalog/dirty-read/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function DirtyReadStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DirtyReadScene runKey={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
