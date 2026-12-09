import { BusyDatabaseScene } from "@/entities/pattern/catalog/busy-database/BusyDatabaseScene";
import { STORY } from "@/entities/pattern/catalog/busy-database/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters over the recorded SQLite runs and the one-connection model. */
export function BusyDatabaseStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BusyDatabaseScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
