import { PartitionScene } from "@/entities/pattern/catalog/hot-partition/PartitionScene";
import { RunScene } from "@/entities/pattern/catalog/hot-partition/RunScene";
import { STORY } from "@/entities/pattern/catalog/hot-partition/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: runs of the partition model, then the recorded Redis Cluster run. */
export function HotPartitionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "run" ? <RunScene /> : <PartitionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
