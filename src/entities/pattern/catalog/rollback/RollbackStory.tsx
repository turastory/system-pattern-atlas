import { RollbackScene } from "@/entities/pattern/catalog/rollback/RollbackScene";
import { STORY } from "@/entities/pattern/catalog/rollback/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded rollbacks of a bad release on k3s. */
export function RollbackStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RollbackScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
