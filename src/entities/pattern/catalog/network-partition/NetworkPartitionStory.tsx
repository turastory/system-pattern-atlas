import { NetworkPartitionScene } from "@/entities/pattern/catalog/network-partition/NetworkPartitionScene";
import { STORY } from "@/entities/pattern/catalog/network-partition/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded etcd run. */
export function NetworkPartitionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <NetworkPartitionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
