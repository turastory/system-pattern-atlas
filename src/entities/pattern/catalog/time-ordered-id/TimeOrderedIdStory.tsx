import { IdScene } from "@/entities/pattern/catalog/time-ordered-id/IdScene";
import { PgRunScene } from "@/entities/pattern/catalog/time-ordered-id/PgRunScene";
import { STORY } from "@/entities/pattern/catalog/time-ordered-id/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of the id schemes, then the recorded PostgreSQL run. */
export function TimeOrderedIdStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "pg" ? <PgRunScene /> : <IdScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
