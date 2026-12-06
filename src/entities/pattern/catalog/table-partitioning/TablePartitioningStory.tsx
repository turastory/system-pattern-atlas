import { PartitionScene } from "@/entities/pattern/catalog/table-partitioning/PartitionScene";
import { STORY } from "@/entities/pattern/catalog/table-partitioning/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs on one PostgreSQL. */
export function TablePartitioningStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PartitionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
