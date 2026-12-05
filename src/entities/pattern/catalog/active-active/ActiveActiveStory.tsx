import { ActiveActiveScene } from "@/entities/pattern/catalog/active-active/ActiveActiveScene";
import { STORY } from "@/entities/pattern/catalog/active-active/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: recorded nginx and PostgreSQL 17 runs, and a model of one write. */
export function ActiveActiveStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ActiveActiveScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
