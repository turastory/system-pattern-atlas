import { GossipScene } from "@/entities/pattern/catalog/gossip-protocol/GossipScene";
import { STORY } from "@/entities/pattern/catalog/gossip-protocol/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: all-to-all heartbeats, then recorded memberlist runs. */
export function GossipStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <GossipScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
