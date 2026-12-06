import { SchemaMigrationScene } from "@/entities/pattern/catalog/schema-migration/SchemaMigrationScene";
import { STORY } from "@/entities/pattern/catalog/schema-migration/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs on PostgreSQL and MySQL. */
export function SchemaMigrationStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SchemaMigrationScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
