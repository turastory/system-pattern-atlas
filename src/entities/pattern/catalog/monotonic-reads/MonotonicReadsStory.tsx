import { MonotonicReadsScene } from "@/entities/pattern/catalog/monotonic-reads/MonotonicReadsScene";
import { STORY } from "@/entities/pattern/catalog/monotonic-reads/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded PostgreSQL 17 case. */
export function MonotonicReadsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MonotonicReadsScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
