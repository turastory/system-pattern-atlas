import { BulkheadScene } from "@/entities/pattern/catalog/bulkhead/BulkheadScene";
import { STORY } from "@/entities/pattern/catalog/bulkhead/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the bulkhead model. */
export function BulkheadStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BulkheadScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
