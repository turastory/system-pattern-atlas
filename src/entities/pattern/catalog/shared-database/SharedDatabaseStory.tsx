import { SharedDatabaseScene } from "@/entities/pattern/catalog/shared-database/SharedDatabaseScene";
import { STORY } from "@/entities/pattern/catalog/shared-database/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: one shared schema, what breaks it, then the database-per-service fix. */
export function SharedDatabaseStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SharedDatabaseScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
