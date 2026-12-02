import { SnapshotIsolationScene } from "@/entities/pattern/catalog/snapshot-isolation/SnapshotIsolationScene";
import { STORY } from "@/entities/pattern/catalog/snapshot-isolation/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function SnapshotIsolationStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SnapshotIsolationScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
