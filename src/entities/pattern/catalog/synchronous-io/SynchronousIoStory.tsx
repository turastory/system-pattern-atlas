import { SyncIoScene } from "@/entities/pattern/catalog/synchronous-io/SyncIoScene";
import { STORY } from "@/entities/pattern/catalog/synchronous-io/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters over the thread-pool model and the recorded Go thread counts. */
export function SynchronousIoStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SyncIoScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
