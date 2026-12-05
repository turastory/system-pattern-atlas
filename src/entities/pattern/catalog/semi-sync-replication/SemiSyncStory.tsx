import { SemiSyncScene } from "@/entities/pattern/catalog/semi-sync-replication/SemiSyncScene";
import { STORY } from "@/entities/pattern/catalog/semi-sync-replication/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded MySQL or PostgreSQL run. */
export function SemiSyncStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SemiSyncScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
