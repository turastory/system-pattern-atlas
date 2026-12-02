import { PoolScene } from "@/entities/pattern/catalog/connection-pool-exhaustion/PoolScene";
import { STORY } from "@/entities/pattern/catalog/connection-pool-exhaustion/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the connection pool model. */
export function ConnectionPoolExhaustionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PoolScene run={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
