import { ReplicationLagScene } from "@/entities/pattern/catalog/replication-lag/ReplicationLagScene";
import { STORY } from "@/entities/pattern/catalog/replication-lag/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded PostgreSQL 17 or MySQL 8.4 case. */
export function ReplicationLagStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ReplicationLagScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
