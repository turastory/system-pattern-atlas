import { ReadReplicaScene } from "@/entities/pattern/catalog/read-replica/ReadReplicaScene";
import { STORY } from "@/entities/pattern/catalog/read-replica/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: a load model and recorded PostgreSQL 17 routing and failover runs. */
export function ReadReplicaStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ReadReplicaScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
